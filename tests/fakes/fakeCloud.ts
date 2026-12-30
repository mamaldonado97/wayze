import {
  appendDayChange,
  clearDayChanges,
  removeDayChange,
  type DayChangesByDate,
} from '../../src/domain/replanning';
import {
  applyBookingChange,
  applyStopVisitChange,
  applyStopVisitTimeChange,
  readStoredBookings,
  type StoredBooking,
  type ShareLink,
  type ShareRole,
  sortTickets,
  type TicketStore,
  type TicketWithContent,
  type StopVisitTimes,
  type StoredTrip,
  type Trip,
  type TripList,
  type TripRepository,
  toStoredBooking,
} from '../../src/domain/trip';
import type { AccountUser } from '../../src/infrastructure/firebase';
import { fail, succeed } from '../../src/shared/lib';
import { createFakeCloudSharing } from './fakeCloudSharing';

interface CloudTrip {
  readonly ownerId: string;
  readonly ownerEmail: string;
  // Writable: the owner may replace it (replaceTripSource).
  sourceText: string;
  mealSelections: Record<string, string>;
  bookings: Record<string, StoredBooking>;
  dayChanges: DayChangesByDate;
  updatedAt: string;
  /** Email → role, as the `members` subcollection. */
  readonly members: Map<string, ShareRole>;
  /** uid → visited stops, as the `userState` subcollection. */
  readonly visitedStopIds: Map<string, string[]>;
  /** uid → when each stop was ticked off, also in `userState`. */
  readonly visitTimes: Map<string, StopVisitTimes>;
}

const FIXED_TIMESTAMP = '2026-11-29T10:00:00.000Z';

/**
 * Firestore in memory, with the same access rules as firestore.rules: each
 * user sees the trips they own and those shared with them.
 */
export class FakeCloud {
  readonly trips = new Map<string, CloudTrip>();
  /** The tickets by trip, as the `tickets` subcollection. */
  readonly tickets = new Map<string, readonly TicketWithContent[]>();
  readonly invites = new Map<string, ShareLink & { readonly createdBy: string }>();
  /** Sharing waits for the server, so it fails while this is set. */
  isOffline = false;
  /** Signing out now would lose changes. */
  hasUnsentChanges = false;
  /** The server refuses meal choices and uploads, as firestore.rules may. */
  isRefusingWrites = false;
  private readonly listeners = new Map<string, Set<() => void>>();
  private nextTripNumber = 1;

  createRepository(
    user: AccountUser,
    parseTrip: (sourceText: string) => Trip | undefined,
    onWriteError?: (error: unknown) => void,
  ) {
    return createFakeCloudRepository({ cloud: this, user, parseTrip, onWriteError });
  }

  createSharing(user: AccountUser) {
    return createFakeCloudSharing(this, user);
  }

  addTrip(tripId: string, trip: CloudTrip): void {
    this.trips.set(tripId, trip);
    this.notify(tripId);
  }

  setTickets(tripId: string, tickets: readonly TicketWithContent[]): void {
    this.tickets.set(tripId, tickets);
    this.notify(tripId);
  }

  createTripId(): string {
    const tripId = `cloud-trip-${String(this.nextTripNumber)}`;
    this.nextTripNumber += 1;
    return tripId;
  }

  /** As if someone else changed the trip: open screens hear about it. */
  changeElsewhere(tripId: string, change: (trip: CloudTrip) => void): void {
    const trip = this.trips.get(tripId);
    if (trip !== undefined) {
      change(trip);
      this.notify(tripId);
    }
  }

  listen(tripId: string, listener: () => void): () => void {
    const listeners = this.listeners.get(tripId) ?? new Set();
    listeners.add(listener);
    this.listeners.set(tripId, listeners);
    return () => listeners.delete(listener);
  }

  notify(tripId: string): void {
    this.listeners.get(tripId)?.forEach((listener) => {
      listener();
    });
  }
}

export function newCloudTrip(owner: AccountUser, sourceText: string): CloudTrip {
  return {
    ownerId: owner.uid,
    ownerEmail: owner.email,
    sourceText,
    mealSelections: {},
    bookings: {},
    dayChanges: {},
    updatedAt: FIXED_TIMESTAMP,
    members: new Map(),
    visitedStopIds: new Map(),
    visitTimes: new Map(),
  };
}

function createFakeCloudRepository(params: {
  readonly cloud: FakeCloud;
  readonly user: AccountUser;
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  readonly onWriteError?: ((error: unknown) => void) | undefined;
}): TripRepository {
  const { cloud, user, parseTrip } = params;

  function roleOf(trip: CloudTrip): 'owner' | ShareRole | undefined {
    return trip.ownerId === user.uid ? 'owner' : trip.members.get(user.email);
  }

  function read(tripId: string): StoredTrip | undefined {
    const cloudTrip = cloud.trips.get(tripId);
    const role = cloudTrip === undefined ? undefined : roleOf(cloudTrip);
    const trip = cloudTrip === undefined ? undefined : parseTrip(cloudTrip.sourceText);
    if (cloudTrip === undefined || role === undefined || trip === undefined) {
      return undefined;
    }
    return {
      tripId,
      trip,
      sourceText: cloudTrip.sourceText,
      mealSelections: { ...cloudTrip.mealSelections },
      bookings: readStoredBookings(cloudTrip.bookings),
      dayChanges: cloudTrip.dayChanges,
      visitedStopIds: [...(cloudTrip.visitedStopIds.get(user.uid) ?? [])],
      visitTimes: { ...cloudTrip.visitTimes.get(user.uid) },
      savedAt: cloudTrip.updatedAt,
      storage: { kind: 'cloud', role, ownerEmail: cloudTrip.ownerEmail },
    };
  }

  /** Shared changes, which only the owner and writers may make (firestore.rules). */
  function changeAsEditor(tripId: string, change: (trip: CloudTrip) => void): Promise<void> {
    const trip = cloud.trips.get(tripId);
    const role = trip === undefined ? undefined : roleOf(trip);
    if (trip !== undefined && (role === 'owner' || role === 'writer')) {
      change(trip);
      cloud.notify(tripId);
    }
    return Promise.resolve();
  }

  function listTrips(): TripList {
    return {
      trips: [...cloud.trips.keys()].map(read).filter((storedTrip) => storedTrip !== undefined),
      unreadableTrips: [...cloud.trips].flatMap(([tripId, { sourceText, ownerEmail, ...trip }]) => {
        const role = roleOf({ sourceText, ownerEmail, ...trip });
        return role === undefined || parseTrip(sourceText) !== undefined
          ? []
          : [{ tripId, title: 'Lisboa', sourceText, storage: { kind: 'cloud', role, ownerEmail } }];
      }),
    };
  }

  function isEditor(tripId: string): boolean {
    const trip = cloud.trips.get(tripId);
    const role = trip === undefined ? undefined : roleOf(trip);
    return role === 'owner' || role === 'writer';
  }

  function listTickets(tripId: string) {
    return sortTickets((cloud.tickets.get(tripId) ?? []).map(({ ticket }) => ticket));
  }

  const tickets: TicketStore = {
    listTickets: (tripId) => Promise.resolve(listTickets(tripId)),
    readTicketContent: ({ tripId, ticketId }) =>
      Promise.resolve(
        cloud.tickets.get(tripId)?.find(({ ticket }) => ticket.ticketId === ticketId)?.content,
      ),
    addTicket: ({ tripId, ticket, content }) => {
      if (isEditor(tripId)) {
        cloud.setTickets(tripId, [...(cloud.tickets.get(tripId) ?? []), { ticket, content }]);
      }
      return Promise.resolve();
    },
    removeTicket: ({ tripId, ticketId }) => {
      if (isEditor(tripId)) {
        const kept = (cloud.tickets.get(tripId) ?? []).filter(
          ({ ticket }) => ticket.ticketId !== ticketId,
        );
        cloud.setTickets(tripId, kept);
      }
      return Promise.resolve();
    },
    subscribeToTickets: (tripId, onChange) =>
      cloud.listen(tripId, () => {
        onChange(listTickets(tripId));
      }),
  };

  return {
    tickets,
    listTrips: () => Promise.resolve(listTrips()),
    getTrip: (tripId) => Promise.resolve(read(tripId)),
    saveTrip: (sourceText) => {
      if (parseTrip(sourceText) === undefined) {
        return Promise.resolve(fail('invalidTrip'));
      }
      const tripId = cloud.createTripId();
      cloud.addTrip(tripId, newCloudTrip(user, sourceText));
      const storedTrip = read(tripId);
      return Promise.resolve(storedTrip === undefined ? fail('invalidTrip') : succeed(storedTrip));
    },
    uploadTrip: (storedTrip, uploadedTickets) => {
      if (cloud.isOffline || cloud.isRefusingWrites) {
        return Promise.resolve(fail(cloud.isOffline ? 'offline' : 'rejected'));
      }
      cloud.addTrip(storedTrip.tripId, {
        ...newCloudTrip(user, storedTrip.sourceText),
        mealSelections: { ...storedTrip.mealSelections },
        bookings: Object.fromEntries(
          Object.entries(storedTrip.bookings).map(([id, booking]) => [
            id,
            toStoredBooking(booking),
          ]),
        ),
        dayChanges: Object.fromEntries(
          Object.entries(storedTrip.dayChanges).map(([date, changes]) => [
            date,
            changes.map((change) => ({ ...change, createdBy: change.createdBy ?? user.email })),
          ]),
        ),
        visitedStopIds: new Map([[user.uid, [...storedTrip.visitedStopIds]]]),
        visitTimes: new Map([[user.uid, storedTrip.visitTimes]]),
      });
      cloud.setTickets(storedTrip.tripId, uploadedTickets);
      return Promise.resolve(succeed(undefined));
    },
    replaceTripSource: ({ tripId, sourceText }) => {
      const cloudTrip = cloud.trips.get(tripId);
      if (cloudTrip === undefined || roleOf(cloudTrip) === undefined) {
        return Promise.resolve(fail('notFound'));
      }
      if (roleOf(cloudTrip) !== 'owner') {
        return Promise.resolve(fail('notAllowed'));
      }
      if (parseTrip(sourceText) === undefined) {
        return Promise.resolve(fail('invalidTrip'));
      }
      cloudTrip.sourceText = sourceText;
      cloud.notify(tripId);
      const storedTrip = read(tripId);
      return Promise.resolve(storedTrip === undefined ? fail('notFound') : succeed(storedTrip));
    },
    deleteTrip: (tripId) => {
      const trip = cloud.trips.get(tripId);
      if (trip !== undefined && roleOf(trip) === 'owner') {
        cloud.trips.delete(tripId);
      } else {
        trip?.members.delete(user.email);
      }
      cloud.notify(tripId);
      return Promise.resolve();
    },
    selectMealOption: ({ tripId, stopId, restaurantId }) => {
      if (cloud.isRefusingWrites) {
        params.onWriteError?.(new Error('permission-denied'));
        return Promise.resolve();
      }
      const trip = cloud.trips.get(tripId);
      const role = trip === undefined ? undefined : roleOf(trip);
      if (trip !== undefined && (role === 'owner' || role === 'writer')) {
        trip.mealSelections[stopId] = restaurantId;
        cloud.notify(tripId);
      }
      return Promise.resolve();
    },
    setBooking: (change) => {
      const trip = cloud.trips.get(change.tripId);
      const role = trip === undefined ? undefined : roleOf(trip);
      if (trip !== undefined && (role === 'owner' || role === 'writer')) {
        trip.bookings = applyBookingChange(trip.bookings, change);
        cloud.notify(change.tripId);
      }
      return Promise.resolve();
    },
    addDayChange: ({ tripId, date, change }) =>
      changeAsEditor(tripId, (trip) => {
        trip.dayChanges = appendDayChange(trip.dayChanges, {
          date,
          change: { ...change, createdBy: change.createdBy ?? user.email },
        });
      }),
    removeDayChange: ({ tripId, date, changeId }) =>
      changeAsEditor(tripId, (trip) => {
        trip.dayChanges = removeDayChange(trip.dayChanges, { date, changeId });
      }),
    clearDayChanges: ({ tripId, date }) =>
      changeAsEditor(tripId, (trip) => {
        trip.dayChanges = clearDayChanges(trip.dayChanges, date);
      }),
    setStopVisited: (change) => {
      const trip = cloud.trips.get(change.tripId);
      if (trip !== undefined && roleOf(trip) !== undefined) {
        const visited = trip.visitedStopIds.get(user.uid) ?? [];
        trip.visitedStopIds.set(user.uid, applyStopVisitChange(visited, change));
        const times = trip.visitTimes.get(user.uid) ?? {};
        trip.visitTimes.set(user.uid, applyStopVisitTimeChange(times, change));
        cloud.notify(change.tripId);
      }
      return Promise.resolve();
    },
    subscribeToTrip: (tripId, onChange) =>
      cloud.listen(tripId, () => {
        onChange(read(tripId));
      }),
  };
}
