import {
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  FieldPath,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase/firestore';
import { z } from 'zod';
import {
  readStoredBookings,
  toStoredBooking,
  type DayChangeRemoval,
  type ShareRole,
  type StoredTrip,
  type Trip,
  type TripRepository,
} from '../../domain/trip';
import { readStoredDayChanges, toStoredDayChange } from '../../schema';
import { fail, succeed } from '../../shared/lib';
import type { AccountUser } from './accountSession';
import { INVITES, MEMBERS, memberDocumentSchema, TRIPS, USER_STATE } from './firestoreCollections';

/** A trip document, as firestore.rules allows it to be written. */
const tripDocumentSchema = z.object({
  ownerId: z.string(),
  ownerEmail: z.string(),
  title: z.string(),
  sourceText: z.string(),
  mealSelections: z.record(z.string(), z.string()).default({}),
  bookings: z
    .record(z.string(), z.object({ time: z.string().optional(), note: z.string().optional() }))
    .default({}),
  // By date: a list of changes each (ADR 0016), read leniently by readStoredDayChanges.
  dayChanges: z.record(z.string(), z.array(z.unknown())).default({}),
  updatedAt: z.string(),
});
type TripDocument = z.infer<typeof tripDocumentSchema>;

const userStateSchema = z.object({
  visitedStopIds: z.array(z.string()).default([]),
  // When each stop was ticked off (ISO); ticks from before it was kept have none.
  visitTimes: z.record(z.string(), z.string()).default({}),
});
type UserState = z.infer<typeof userStateSchema>;
const EMPTY_USER_STATE: UserState = { visitedStopIds: [], visitTimes: {} };

export interface CloudTripRepositoryDependencies {
  readonly firestore: Firestore;
  readonly user: AccountUser;
  /** Turns a prompt output into a trip, or `undefined` if it has errors (the import validator). */
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  readonly createTripId?: () => string;
  readonly now?: () => Date;
  /** Writes are confirmed by Firestore later (or once back online); failures end up here. */
  readonly onWriteError?: (error: unknown) => void;
}

/**
 * Reads a document, falling back to the local cache when offline. `undefined`
 * if it does not exist, cannot be read, or is not cached.
 */
async function readDocument(reference: DocumentReference): Promise<DocumentSnapshot | undefined> {
  try {
    return await getDoc(reference);
  } catch {
    try {
      return await getDocFromCache(reference);
    } catch {
      return undefined;
    }
  }
}

/**
 * Trips in the user's Wayze account. Firestore keeps a copy on the device:
 * reads work offline and writes are queued until the connection returns, so
 * writes are not awaited (they would wait for the server while offline).
 * Who can read or change what is enforced by firestore.rules.
 */
export function createCloudTripRepository(
  dependencies: CloudTripRepositoryDependencies,
): TripRepository {
  const { firestore, user, parseTrip } = dependencies;
  const createTripId = dependencies.createTripId ?? (() => doc(collection(firestore, TRIPS)).id);
  const timestamp = () => (dependencies.now?.() ?? new Date()).toISOString();
  const reportWriteError = dependencies.onWriteError ?? (() => undefined);

  const tripReference = (tripId: string) => doc(firestore, TRIPS, tripId);
  const userStateReference = (tripId: string) =>
    doc(firestore, TRIPS, tripId, USER_STATE, user.uid);
  const myMemberReference = (tripId: string) => doc(firestore, TRIPS, tripId, MEMBERS, user.email);

  function queueWrite(write: Promise<unknown>): void {
    write.catch(reportWriteError);
  }

  async function readMyRole(
    tripId: string,
    document: TripDocument,
  ): Promise<'owner' | ShareRole | undefined> {
    if (document.ownerId === user.uid) {
      return 'owner';
    }
    const member = memberDocumentSchema.safeParse(
      (await readDocument(myMemberReference(tripId)))?.data(),
    );
    return member.success ? member.data.role : undefined;
  }

  function toStoredTrip(params: {
    tripId: string;
    document: TripDocument;
    role: 'owner' | ShareRole;
    userState: UserState;
  }): StoredTrip | undefined {
    const trip = parseTrip(params.document.sourceText);
    return trip === undefined
      ? undefined
      : {
          tripId: params.tripId,
          trip,
          sourceText: params.document.sourceText,
          mealSelections: params.document.mealSelections,
          bookings: readStoredBookings(params.document.bookings),
          dayChanges: readStoredDayChanges(params.document.dayChanges),
          visitedStopIds: params.userState.visitedStopIds,
          visitTimes: params.userState.visitTimes,
          savedAt: params.document.updatedAt,
          storage: { kind: 'cloud', role: params.role, ownerEmail: params.document.ownerEmail },
        };
  }

  async function readTrip(
    tripId: string,
    withPrivateState: boolean,
  ): Promise<StoredTrip | undefined> {
    const parsed = tripDocumentSchema.safeParse(
      (await readDocument(tripReference(tripId)))?.data(),
    );
    if (!parsed.success) {
      return undefined;
    }
    const role = await readMyRole(tripId, parsed.data);
    if (role === undefined) {
      return undefined;
    }
    const state = withPrivateState
      ? userStateSchema.safeParse((await readDocument(userStateReference(tripId)))?.data())
      : undefined;
    return toStoredTrip({
      tripId,
      document: parsed.data,
      role,
      userState: state?.success === true ? state.data : EMPTY_USER_STATE,
    });
  }

  /**
   * Members and share links go in the same batch as the trip: the rules check
   * ownership against the trip, which is gone afterwards. Other people's
   * private state cannot be deleted by the owner and is left behind, unreachable.
   */
  async function deleteOwnedTrip(tripId: string): Promise<void> {
    const [members, links] = await Promise.all([
      getDocs(collection(firestore, TRIPS, tripId, MEMBERS)),
      getDocs(
        query(
          collection(firestore, INVITES),
          where('createdBy', '==', user.uid),
          where('tripId', '==', tripId),
        ),
      ),
    ]);
    const batch = writeBatch(firestore);
    [...members.docs, ...links.docs].forEach((snapshot) => batch.delete(snapshot.ref));
    batch.delete(userStateReference(tripId));
    batch.delete(tripReference(tripId));
    await batch.commit();
  }

  /**
   * Removes one change of a day as it is stored, so that `arrayRemove` leaves
   * alone whatever others added meanwhile. Works offline from the cached copy.
   * Resolves once the write is in the local copy, like the other changes: the
   * app reads the trip again then, and must not find the change still there.
   */
  async function removeStoredDayChange({ tripId, date, changeId }: DayChangeRemoval) {
    const parsed = tripDocumentSchema.safeParse(
      (await readDocument(tripReference(tripId)))?.data(),
    );
    const storedChange = parsed.success
      ? parsed.data.dayChanges[date]?.find(
          (change) => z.object({ changeId: z.literal(changeId) }).safeParse(change).success,
        )
      : undefined;
    if (storedChange !== undefined) {
      queueWrite(
        updateDoc(
          tripReference(tripId),
          new FieldPath('dayChanges', date),
          arrayRemove(storedChange),
          'updatedAt',
          timestamp(),
        ),
      );
    }
  }

  async function listTripIds(): Promise<string[]> {
    const [owned, sharedWithMe] = await Promise.all([
      getDocs(query(collection(firestore, TRIPS), where('ownerId', '==', user.uid))),
      getDocs(query(collectionGroup(firestore, MEMBERS), where('email', '==', user.email))),
    ]);
    const sharedIds = sharedWithMe.docs
      .map((member) => memberDocumentSchema.safeParse(member.data()))
      .filter((member) => member.success)
      .map((member) => member.data.tripId);
    return [...new Set([...owned.docs.map((trip) => trip.id), ...sharedIds])];
  }

  async function listTrips(): Promise<StoredTrip[]> {
    const tripIds = await listTripIds();
    const trips = await Promise.all(tripIds.map((tripId) => readTrip(tripId, false)));
    return trips
      .filter((storedTrip) => storedTrip !== undefined)
      .sort((first, second) =>
        first.trip.overview.startDate.localeCompare(second.trip.overview.startDate),
      );
  }

  return {
    listTrips,
    getTrip: (tripId) => readTrip(tripId, true),

    // Every trip of a signed-in user lives in the account, whatever the import screen asks for.
    saveTrip: (sourceText) => {
      const trip = parseTrip(sourceText);
      if (trip === undefined) {
        return Promise.resolve(fail('invalidTrip'));
      }
      const tripId = createTripId();
      const now = timestamp();
      const document = {
        ownerId: user.uid,
        ownerEmail: user.email,
        title: trip.overview.destination,
        destination: trip.overview.destination,
        startDate: trip.overview.startDate,
        endDate: trip.overview.endDate,
        schemaVersion: trip.meta.schemaVersion,
        sourceText,
        mealSelections: {},
        bookings: {},
        dayChanges: {},
        createdAt: now,
        updatedAt: now,
      };
      queueWrite(setDoc(tripReference(tripId), document));
      return Promise.resolve(
        succeed({
          tripId,
          trip,
          sourceText,
          mealSelections: {},
          bookings: {},
          dayChanges: {},
          visitedStopIds: [],
          visitTimes: {},
          savedAt: now,
          storage: { kind: 'cloud', role: 'owner', ownerEmail: user.email },
        }),
      );
    },

    // Only the owner may change what the trip is made of (firestore.rules).
    replaceTripSource: async ({ tripId, sourceText }) => {
      const storedTrip = await readTrip(tripId, true);
      if (storedTrip === undefined) {
        return fail('notFound');
      }
      if (storedTrip.storage.kind !== 'cloud' || storedTrip.storage.role !== 'owner') {
        return fail('notAllowed');
      }
      const trip = parseTrip(sourceText);
      if (trip === undefined) {
        return fail('invalidTrip');
      }
      const now = timestamp();
      queueWrite(updateDoc(tripReference(tripId), { sourceText, updatedAt: now }));
      return succeed({ ...storedTrip, trip, sourceText, savedAt: now });
    },

    // The owner deletes the trip for everyone; anyone else just leaves it.
    deleteTrip: async (tripId) => {
      const storedTrip = await readTrip(tripId, false);
      const isOwner = storedTrip?.storage.kind === 'cloud' && storedTrip.storage.role === 'owner';
      if (isOwner) {
        queueWrite(deleteOwnedTrip(tripId));
      } else {
        queueWrite(deleteDoc(userStateReference(tripId)));
        queueWrite(deleteDoc(myMemberReference(tripId)));
      }
    },

    selectMealOption: ({ tripId, stopId, restaurantId }) => {
      queueWrite(
        updateDoc(tripReference(tripId), {
          [`mealSelections.${stopId}`]: restaurantId,
          updatedAt: timestamp(),
        }),
      );
      return Promise.resolve();
    },

    // A FieldPath, because a reservation named after a notice may contain dots or spaces.
    setBooking: ({ tripId, reservationId, booking }) => {
      queueWrite(
        updateDoc(
          tripReference(tripId),
          new FieldPath('bookings', reservationId),
          booking === undefined ? deleteField() : toStoredBooking(booking),
          'updatedAt',
          timestamp(),
        ),
      );
      return Promise.resolve();
    },

    // One array per date, written by field: arrayUnion keeps changes others add at the same time.
    addDayChange: ({ tripId, date, change }) => {
      queueWrite(
        updateDoc(
          tripReference(tripId),
          new FieldPath('dayChanges', date),
          arrayUnion(toStoredDayChange({ ...change, createdBy: change.createdBy ?? user.email })),
          'updatedAt',
          timestamp(),
        ),
      );
      return Promise.resolve();
    },

    removeDayChange: (removal) => removeStoredDayChange(removal).catch(reportWriteError),

    clearDayChanges: ({ tripId, date }) => {
      queueWrite(
        updateDoc(
          tripReference(tripId),
          new FieldPath('dayChanges', date),
          deleteField(),
          'updatedAt',
          timestamp(),
        ),
      );
      return Promise.resolve();
    },

    setStopVisited: ({ tripId, stopIds, isVisited, visitedAt }) => {
      if (stopIds.length > 0) {
        // A time is added to each stop ticked off, and taken from each one ticked back.
        const timeValue = isVisited ? visitedAt : deleteField();
        queueWrite(
          setDoc(
            userStateReference(tripId),
            {
              visitedStopIds: isVisited ? arrayUnion(...stopIds) : arrayRemove(...stopIds),
              ...(timeValue === undefined
                ? {}
                : {
                    visitTimes: Object.fromEntries(stopIds.map((stopId) => [stopId, timeValue])),
                  }),
            },
            { merge: true },
          ),
        );
      }
      return Promise.resolve();
    },

    subscribeToTrip: (tripId, onChange) => {
      // Each snapshot reads the trip again; a slow read must not overwrite a newer one.
      let latestReadNumber = 0;
      const refresh = () => {
        latestReadNumber += 1;
        const readNumber = latestReadNumber;
        void readTrip(tripId, true).then((storedTrip) => {
          if (readNumber === latestReadNumber) {
            onChange(storedTrip);
          }
        });
      };
      const stopTrip = onSnapshot(tripReference(tripId), refresh, () => {
        onChange(undefined);
      });
      const stopState = onSnapshot(userStateReference(tripId), refresh, () => undefined);
      return () => {
        stopTrip();
        stopState();
      };
    },
  };
}
