import type { Result } from '../../shared/lib';
import type { DayChange, DayChangesByDate } from '../replanning';
import type { IsoDate } from '../schedule';
import type { MealSelections } from './itineraryQueries';
import type { Booking, Bookings } from './reservations';
import type { TicketStore, TicketWithContent } from './tickets';
import type { Trip } from './trip';
import type { StopVisitTimes } from './visitedStops';

/** Where a trip lives besides this device's cache. */
export type TripStorage =
  | { readonly kind: 'device' }
  | {
      /** In the user's Wayze account (Firestore), possibly shared with others. */
      readonly kind: 'cloud';
      /** What the signed-in user can do with it. */
      readonly role: 'owner' | ShareRole;
      readonly ownerEmail: string;
    };

/** A trip as the app keeps it: the parsed data plus what the traveller chose. */
export interface StoredTrip {
  readonly tripId: string;
  readonly trip: Trip;
  /** The prompt output the trip was read from, as validated. */
  readonly sourceText: string;
  readonly mealSelections: MealSelections;
  /** Reservations already made (see `listReservations`). Shared with everyone on the trip. */
  readonly bookings: Bookings;
  /** How the days were adjusted (delays, stops seen on the way or skipped). Shared. */
  readonly dayChanges: DayChangesByDate;
  /** Stops the traveller ticked off as visited, by `paradaId`. Private to each person. */
  readonly visitedStopIds: readonly string[];
  /** When each of them was ticked off, if known. Private too. */
  readonly visitTimes: StopVisitTimes;
  /** ISO timestamp of the last time this copy was saved or synchronised. */
  readonly savedAt: string;
  readonly storage: TripStorage;
}

/**
 * A saved trip that no longer passes validation (a newer version of the app is
 * stricter, or the data is damaged). It is listed so that it never vanishes silently.
 */
export interface UnreadableTrip {
  readonly tripId: string;
  /** Where the trip goes, if that much can still be read. */
  readonly title: string | undefined;
  /** What is saved, exactly as it is, so that it can be recovered. */
  readonly sourceText: string;
  readonly storage: TripStorage;
}

export interface TripList {
  readonly trips: readonly StoredTrip[];
  readonly unreadableTrips: readonly UnreadableTrip[];
}

export type SaveTripFailure = 'invalidTrip';

/** Why a trip of this device could not be copied to the account. */
export type UploadTripFailure = 'offline' | 'rejected';

/** Why the content of a saved trip could not be replaced. */
export type ReplaceTripFailure = 'invalidTrip' | 'notFound' | 'notAllowed';

/** New content for a saved trip, such as the same plan with its guide added. */
export interface TripSourceChange {
  readonly tripId: string;
  readonly sourceText: string;
}

/** Reader can only look; writer can also change the trip (e.g. choose meals). */
export type ShareRole = 'reader' | 'writer';

export interface MealSelectionChange {
  readonly tripId: string;
  readonly stopId: string;
  readonly restaurantId: string;
}

/** Marks a reservation as made (with optional time and note), or as pending with `undefined`. */
export interface BookingChange {
  readonly tripId: string;
  readonly reservationId: string;
  readonly booking: Booking | undefined;
}

/** Ticks several stops off (or back) at once; see `listStopsChangedByVisit`. */
export interface StopVisitChange {
  readonly tripId: string;
  readonly stopIds: readonly string[];
  readonly isVisited: boolean;
  /** ISO timestamp of the tick; left out when it is not known (copying old ticks). */
  readonly visitedAt?: string | undefined;
}

/** Adds a change to a day of the trip. */
export interface DayChangeAddition {
  readonly tripId: string;
  readonly date: IsoDate;
  readonly change: DayChange;
}

/** Takes one change back («Deshacer»). */
export interface DayChangeRemoval {
  readonly tripId: string;
  readonly date: IsoDate;
  readonly changeId: string;
}

/** Takes every change of a day back («Volver al plan original»). */
export interface DayChangesReset {
  readonly tripId: string;
  readonly date: IsoDate;
}

/**
 * Where trips live: this device, or the signed-in user's account. Reads
 * answer from this device straight away, also offline.
 */
export interface TripRepository {
  /** The PDF tickets of the trips' reservations. */
  readonly tickets: TicketStore;
  listTrips(): Promise<TripList>;
  getTrip(tripId: string): Promise<StoredTrip | undefined>;
  /** Saves a validated prompt output as a new trip. */
  saveTrip(sourceText: string): Promise<Result<StoredTrip, SaveTripFailure>>;
  /**
   * Replaces what the trip is made of (its saved document), keeping meal
   * choices, reservations and visits. Only its owner, or this device, may.
   */
  replaceTripSource(change: TripSourceChange): Promise<Result<StoredTrip, ReplaceTripFailure>>;
  /** Deletes the trip; someone it is shared with only leaves it. */
  deleteTrip(tripId: string): Promise<void>;
  selectMealOption(change: MealSelectionChange): Promise<void>;
  setStopVisited(change: StopVisitChange): Promise<void>;
  setBooking(change: BookingChange): Promise<void>;
  /**
   * Day changes are shared, like bookings: whoever can edit the trip makes
   * them, and each one is added or removed on its own so that changes made at
   * the same time by others are kept.
   */
  addDayChange(addition: DayChangeAddition): Promise<void>;
  removeDayChange(removal: DayChangeRemoval): Promise<void>;
  clearDayChanges(reset: DayChangesReset): Promise<void>;
  /**
   * Copies a trip of this device, with everything chosen on it and its tickets, and answers
   * only once the server has accepted it: the device's copy may then be
   * deleted. Trying again does not create a second copy. Only for accounts.
   */
  uploadTrip?(
    storedTrip: StoredTrip,
    tickets: readonly TicketWithContent[],
  ): Promise<Result<void, UploadTripFailure>>;
  /**
   * Calls `onChange` whenever the trip changes elsewhere (another device, a
   * member of the trip), with `undefined` if it stops being available.
   * Only repositories with live data offer it.
   */
  subscribeToTrip?(
    tripId: string,
    onChange: (storedTrip: StoredTrip | undefined) => void,
  ): () => void;
}

/**
 * Whether this person may change what everyone on the trip shares: meal
 * choices, reservations and day changes. Someone who can only look cannot.
 */
export function canEditTrip(storage: TripStorage): boolean {
  return storage.kind === 'device' || storage.role !== 'reader';
}

/**
 * Whether this person may change what the trip is made of (add its guide),
 * not only the choices on it: the owner, or anyone for a trip on this device.
 */
export function canReplaceTripContent(storage: TripStorage): boolean {
  return storage.kind === 'device' || storage.role === 'owner';
}
