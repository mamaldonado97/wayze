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
  getDocFromServer,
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
  type TicketWithContent,
  type Trip,
  type TripList,
  type TripRepository,
  type UnreadableTrip,
  type UploadTripFailure,
} from '../../domain/trip';
import { readStoredDayChanges, toStoredDayChange } from '../../schema';
import { fail, succeed, type Result } from '../../shared/lib';
import type { AccountUser } from './accountSession';
import {
  commitTicket,
  createCloudTicketStore,
  getTicketReference,
  listTicketDocumentsOfTrip,
} from './cloudTicketStore';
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

// With a connection that barely works, Firestore would wait for the server without end.
const UPLOAD_TIMEOUT_MILLISECONDS = 20_000;

export interface CloudTripRepositoryDependencies {
  readonly firestore: Firestore;
  readonly user: AccountUser;
  /** Turns a prompt output into a trip, or `undefined` if it has errors (the import validator). */
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  readonly createTripId?: () => string;
  readonly now?: () => Date;
  /** Writes are confirmed by Firestore later (or once back online); failures end up here. */
  readonly onWriteError?: (error: unknown) => void;
  readonly isOnline?: () => boolean;
  readonly uploadTimeoutMilliseconds?: number;
}

/** Waits for the server to accept a write, but not for ever. */
async function waitForServer(
  write: Promise<unknown>,
  timeoutMilliseconds: number,
): Promise<Result<void, UploadTripFailure>> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Result<void, UploadTripFailure>>((resolve) => {
    timeoutId = setTimeout(() => {
      resolve(fail('offline'));
    }, timeoutMilliseconds);
  });
  const outcome = write.then(
    () => succeed(undefined),
    () => fail('rejected' as const),
  );
  try {
    return await Promise.race([outcome, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Whether the server already has a document; one only written on this device does not count. */
async function isOnServer(reference: DocumentReference): Promise<boolean> {
  try {
    const snapshot = await getDocFromServer(reference);
    return snapshot.exists() && !snapshot.metadata.hasPendingWrites;
  } catch {
    // The rules also refuse to read a trip that does not exist.
    return false;
  }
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
  const isOnline = dependencies.isOnline ?? (() => globalThis.navigator.onLine);
  const uploadTimeoutMilliseconds =
    dependencies.uploadTimeoutMilliseconds ?? UPLOAD_TIMEOUT_MILLISECONDS;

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

  /** The trip as saved and what the user can do with it, whether or not it still validates. */
  async function readAccessibleDocument(
    tripId: string,
  ): Promise<{ readonly document: TripDocument; readonly role: 'owner' | ShareRole } | undefined> {
    const parsed = tripDocumentSchema.safeParse(
      (await readDocument(tripReference(tripId)))?.data(),
    );
    if (!parsed.success) {
      return undefined;
    }
    const role = await readMyRole(tripId, parsed.data);
    return role === undefined ? undefined : { document: parsed.data, role };
  }

  async function readTrip(tripId: string): Promise<StoredTrip | undefined> {
    const accessible = await readAccessibleDocument(tripId);
    if (accessible === undefined) {
      return undefined;
    }
    const state = userStateSchema.safeParse(
      (await readDocument(userStateReference(tripId)))?.data(),
    );
    return toStoredTrip({
      tripId,
      ...accessible,
      userState: state.success ? state.data : EMPTY_USER_STATE,
    });
  }

  /**
   * Members, share links and tickets go in the same batch as the trip: the rules check
   * ownership against the trip, which is gone afterwards. Other people's
   * private state cannot be deleted by the owner and is left behind, unreachable.
   */
  async function deleteOwnedTrip(tripId: string): Promise<void> {
    const [members, links, ticketDocuments] = await Promise.all([
      getDocs(collection(firestore, TRIPS, tripId, MEMBERS)),
      getDocs(
        query(
          collection(firestore, INVITES),
          where('createdBy', '==', user.uid),
          where('tripId', '==', tripId),
        ),
      ),
      listTicketDocumentsOfTrip(firestore, tripId),
    ]);
    const batch = writeBatch(firestore);
    [...members.docs, ...links.docs].forEach((snapshot) => batch.delete(snapshot.ref));
    ticketDocuments.forEach((reference) => batch.delete(reference));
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

  async function listTrips(): Promise<TripList> {
    const tripIds = await listTripIds();
    const trips: StoredTrip[] = [];
    const unreadableTrips: UnreadableTrip[] = [];
    await Promise.all(
      tripIds.map(async (tripId) => {
        const accessible = await readAccessibleDocument(tripId);
        if (accessible === undefined) {
          return;
        }
        const { document, role } = accessible;
        const storedTrip = toStoredTrip({ tripId, ...accessible, userState: EMPTY_USER_STATE });
        if (storedTrip === undefined) {
          unreadableTrips.push({
            tripId,
            title: document.title,
            sourceText: document.sourceText,
            storage: { kind: 'cloud', role, ownerEmail: document.ownerEmail },
          });
        } else {
          trips.push(storedTrip);
        }
      }),
    );
    trips.sort((first, second) =>
      first.trip.overview.startDate.localeCompare(second.trip.overview.startDate),
    );
    unreadableTrips.sort((first, second) => first.tripId.localeCompare(second.tripId));
    return { trips, unreadableTrips };
  }

  function buildTripDocument(params: {
    readonly trip: Trip;
    readonly sourceText: string;
    readonly createdAt: string;
  }) {
    const { trip, sourceText, createdAt } = params;
    return {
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
      createdAt,
      updatedAt: createdAt,
    };
  }

  /** What was chosen on a trip of this device, in the shape the account keeps it. */
  function buildUploadedChoices(storedTrip: StoredTrip) {
    return {
      mealSelections: storedTrip.mealSelections,
      bookings: Object.fromEntries(
        Object.entries(storedTrip.bookings).map(([reservationId, booking]) => [
          reservationId,
          toStoredBooking(booking),
        ]),
      ),
      dayChanges: Object.fromEntries(
        Object.entries(storedTrip.dayChanges).map(([date, changes]) => [
          date,
          changes.map((change) =>
            toStoredDayChange({ ...change, createdBy: change.createdBy ?? user.email }),
          ),
        ]),
      ),
    };
  }

  /**
   * The trip keeps its device id, so trying again after a lost connection
   * finds the first attempt instead of making a second copy. What the server
   * already has is left alone: it may have been changed there since. The
   * visits and tickets go afterwards, because the rules check them against the trip.
   */
  async function uploadTrip(
    storedTrip: StoredTrip,
    tickets: readonly TicketWithContent[],
  ): Promise<Result<void, UploadTripFailure>> {
    if (!isOnline()) {
      return fail('offline');
    }
    const { tripId, trip, sourceText, savedAt } = storedTrip;
    const documents = [
      {
        reference: tripReference(tripId),
        data: {
          ...buildTripDocument({ trip, sourceText, createdAt: savedAt }),
          ...buildUploadedChoices(storedTrip),
        },
      },
      {
        reference: userStateReference(tripId),
        data: { visitedStopIds: storedTrip.visitedStopIds, visitTimes: storedTrip.visitTimes },
      },
    ];
    const uploadAll = async () => {
      for (const { reference, data } of documents) {
        if (!(await isOnServer(reference))) {
          await setDoc(reference, data);
        }
      }
      for (const { ticket, content } of tickets) {
        const { ticketId } = ticket;
        if (!(await isOnServer(getTicketReference({ firestore, tripId, ticketId })))) {
          await commitTicket(firestore, { tripId, ticket, content });
        }
      }
    };
    // Each file gets as long as the trip itself.
    return waitForServer(uploadAll(), uploadTimeoutMilliseconds * (1 + tickets.length));
  }

  return {
    tickets: createCloudTicketStore({ firestore, onWriteError: reportWriteError }),
    listTrips,
    getTrip: readTrip,
    uploadTrip,

    // Every trip of a signed-in user lives in the account, whatever the import screen asks for.
    saveTrip: (sourceText) => {
      const trip = parseTrip(sourceText);
      if (trip === undefined) {
        return Promise.resolve(fail('invalidTrip'));
      }
      const tripId = createTripId();
      const now = timestamp();
      const document = buildTripDocument({ trip, sourceText, createdAt: now });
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
      const storedTrip = await readTrip(tripId);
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
      // Not `readTrip`: a trip that no longer validates can be deleted too.
      if ((await readAccessibleDocument(tripId))?.role === 'owner') {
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
        void readTrip(tripId).then((storedTrip) => {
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
