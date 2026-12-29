import { listIsoDatesBetween } from '../../../domain/schedule';
import {
  countPendingReservations,
  getDaysUntilTrip,
  getTripToday,
  type StoredTrip,
  type TripStorage,
  type UnreadableTrip,
} from '../../../domain/trip';
import { es, formatDateRange } from '../../../shared/i18n';
import { assertNever } from '../../../shared/lib';

export interface TripCardModel {
  readonly tripId: string;
  readonly destination: string;
  readonly country: string;
  readonly dateRange: string;
  readonly stopCount: number;
  readonly countdown: string;
  readonly pendingReservationCount: number;
  /** Where the trip is kept, which also decides what deleting it means. */
  readonly location: TripCardLocation;
}

/** `sharedWithMe`: someone else's account trip; deleting it only leaves it. */
export type TripCardLocation = 'device' | 'account' | 'sharedWithMe';

function getTripCardLocation(storage: TripStorage): TripCardLocation {
  switch (storage.kind) {
    case 'device':
      return 'device';
    case 'cloud':
      return storage.role === 'owner' ? 'account' : 'sharedWithMe';
    default:
      return assertNever(storage);
  }
}

/** What a trip card on "Mis viajes" shows. */
export function buildTripCardModel(storedTrip: StoredTrip, now: Date): TripCardModel {
  const { trip } = storedTrip;
  const tripDayCount = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate).length;
  const daysUntilTrip = getDaysUntilTrip(trip, getTripToday(trip, now));
  return {
    tripId: storedTrip.tripId,
    destination: trip.overview.destination,
    country: trip.overview.country,
    dateRange: formatDateRange(trip.overview.startDate, trip.overview.endDate),
    stopCount: trip.itinerary.filter((stop) => stop.kind === 'activity' || stop.kind === 'meal')
      .length,
    countdown: es.home.countdown(daysUntilTrip, tripDayCount),
    pendingReservationCount: countPendingReservations(trip, storedTrip.bookings),
    location: getTripCardLocation(storedTrip.storage),
  };
}

export type TripDeletionTarget = Pick<TripCardModel, 'tripId' | 'destination' | 'location'>;

/** What the card of a trip that cannot be opened shows. */
export interface UnreadableTripCardModel extends TripDeletionTarget {
  readonly sourceText: string;
}

export function buildUnreadableTripCardModel(
  unreadableTrip: UnreadableTrip,
): UnreadableTripCardModel {
  return {
    tripId: unreadableTrip.tripId,
    destination: unreadableTrip.title ?? es.home.unreadable.untitled,
    location: getTripCardLocation(unreadableTrip.storage),
    sourceText: unreadableTrip.sourceText,
  };
}

const LOCATION_BADGES: Record<
  TripCardLocation,
  { label: string; tone: 'free' | 'neutral' | 'meal' }
> = {
  device: { label: es.home.savedOnDevice, tone: 'neutral' },
  account: { label: es.home.savedInAccount, tone: 'free' },
  sharedWithMe: { label: es.home.sharedWithMe, tone: 'meal' },
};

/** The badge that says where a trip is kept. */
export function getTripLocationBadge(card: Pick<TripCardModel, 'location'>) {
  return LOCATION_BADGES[card.location];
}

/** The delete button's label and the question it asks first, by where the trip is kept. */
export function describeTripDeletion(card: TripDeletionTarget): {
  label: string;
  question: string;
} {
  const { destination } = card;
  switch (card.location) {
    case 'device':
      return {
        label: es.home.deleteTrip(destination),
        question: es.home.deleteConfirmation(destination),
      };
    case 'account':
      return {
        label: es.home.deleteTrip(destination),
        question: es.home.deleteAccountTripConfirmation(destination),
      };
    case 'sharedWithMe':
      return {
        label: es.home.leaveTrip(destination),
        question: es.home.leaveConfirmation(destination),
      };
    default:
      return assertNever(card.location);
  }
}
