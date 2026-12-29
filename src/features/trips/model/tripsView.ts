import { listIsoDatesBetween } from '../../../domain/schedule';
import {
  countPendingReservations,
  getDaysUntilTrip,
  getDeparture,
  getItineraryFocus,
  getStopToHeadTo,
  getTripToday,
  type ItineraryStop,
  type StoredTrip,
  type Trip,
} from '../../../domain/trip';
import { formatTimeOfDay } from '../../../domain/schedule';
import { adjustTripItinerary } from '../../../domain/replanning';
import {
  es,
  formatCompactDateRange,
  formatDayAndMonth,
  formatDuration,
  formatShortDate,
} from '../../../shared/i18n';
import { getTripCardLocation, type TripDeletionTarget } from './tripCard';

type TripPhase = 'underWay' | 'upcoming' | 'past';

/** A trip as a row of the lists of "Mis viajes". */
export interface TripRowView extends TripDeletionTarget {
  readonly isPast: boolean;
  /** The first day, as a calendar page: "14" and "ene". */
  readonly startDay: string;
  readonly startMonth: string;
  /** "14–18 ene, faltan 33 días"; a past trip, only its dates with the year. */
  readonly dates: string;
  readonly pendingReservations: string | undefined;
  /** Someone else's trip. That all of them are only on this device is said once, below the lists. */
  readonly sharedNote: string | undefined;
}

export interface FeaturedNextStop {
  readonly time: string;
  readonly title: string;
  /** "Sal ya · 7 min de trayecto", or the date when the stop is on another day. */
  readonly hint: string | undefined;
}

/** The trip "Mis viajes" puts first: the one under way or, failing that, the nearest one. */
export interface FeaturedTripView extends TripDeletionTarget {
  /** "En curso, día 2 de 3" or "Faltan 33 días". */
  readonly state: string;
  readonly dates: string;
  readonly pendingReservations: string | undefined;
  readonly sharedNote: string | undefined;
  readonly nextStop: FeaturedNextStop | undefined;
  readonly actionLabel: string;
}

export interface TripsView {
  readonly featured: FeaturedTripView | undefined;
  readonly upcoming: readonly TripRowView[];
  readonly past: readonly TripRowView[];
}

interface DatedTrip {
  readonly storedTrip: StoredTrip;
  readonly phase: TripPhase;
  readonly state: string;
}

function dateTrip(storedTrip: StoredTrip, now: Date): DatedTrip {
  const { trip } = storedTrip;
  const dayCount = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate).length;
  const daysUntilTrip = getDaysUntilTrip(trip, getTripToday(trip, now));
  if (daysUntilTrip > 0) {
    return { storedTrip, phase: 'upcoming', state: es.home.daysLeft(daysUntilTrip) };
  }
  const dayNumber = 1 - daysUntilTrip;
  return dayNumber <= dayCount
    ? { storedTrip, phase: 'underWay', state: es.home.underWay(dayNumber, dayCount) }
    : { storedTrip, phase: 'past', state: '' };
}

function describePendingReservations({ trip, bookings }: StoredTrip): string | undefined {
  const count = countPendingReservations(trip, bookings);
  return count === 0 ? undefined : es.home.pendingReservations(count);
}

function describeTrip(storedTrip: StoredTrip, isPast: boolean) {
  const { startDate, endDate, destination } = storedTrip.trip.overview;
  const location = getTripCardLocation(storedTrip.storage);
  return {
    tripId: storedTrip.tripId,
    destination,
    location,
    dates: formatCompactDateRange(startDate, endDate, { hasYear: isPast }),
    // Nothing is left to book once the trip is over.
    pendingReservations: isPast ? undefined : describePendingReservations(storedTrip),
    sharedNote: location === 'sharedWithMe' ? es.home.sharedWithMe : undefined,
  };
}

function buildTripRow({ storedTrip, phase, state }: DatedTrip): TripRowView {
  const isPast = phase === 'past';
  const description = describeTrip(storedTrip, isPast);
  const { day, month } = formatDayAndMonth(storedTrip.trip.overview.startDate);
  return {
    ...description,
    dates: isPast ? description.dates : es.home.datesAndState(description.dates, state),
    isPast,
    startDay: day,
    startMonth: month,
  };
}

function describeStopHint(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly isAtStop: boolean;
  readonly now: Date;
}): string | undefined {
  const { trip, stop, now } = params;
  if (params.isAtStop) {
    return es.day.nowBadge;
  }
  if (stop.date !== getTripToday(trip, now)) {
    return formatShortDate(stop.date);
  }
  const departure = getDeparture(trip, stop, now);
  if (departure === undefined) {
    return undefined;
  }
  const duration = formatDuration(departure.legMinutes);
  return departure.leaveTime === undefined
    ? es.day.leaveNow(duration)
    : es.day.leaveAt(formatTimeOfDay(departure.leaveTime), duration);
}

/** The stop the travellers go to next, with the day as it will really go (ADR 0016). */
function buildFeaturedNextStop(storedTrip: StoredTrip, now: Date): FeaturedNextStop | undefined {
  const trip = adjustTripItinerary(storedTrip.trip, storedTrip);
  const { visitedStopIds, visitTimes } = storedTrip;
  const focus = getItineraryFocus({ trip, now, visitedStopIds, visitTimes });
  if (focus === undefined) {
    return undefined;
  }
  const stop = getStopToHeadTo(focus);
  const isAtStop = focus.isUnderWay && stop === focus.stop;
  return {
    time: formatTimeOfDay(stop.startTime),
    title: stop.title,
    hint: describeStopHint({ trip, stop, isAtStop, now }),
  };
}

function buildFeaturedTrip({ storedTrip, phase, state }: DatedTrip, now: Date): FeaturedTripView {
  const isUnderWay = phase === 'underWay';
  return {
    ...describeTrip(storedTrip, false),
    state,
    nextStop: isUnderWay ? buildFeaturedNextStop(storedTrip, now) : undefined,
    actionLabel: isUnderWay ? es.home.openDay : es.home.openTrip,
  };
}

function compareByStartDate(first: DatedTrip, second: DatedTrip): number {
  const firstDate = first.storedTrip.trip.overview.startDate;
  const secondDate = second.storedTrip.trip.overview.startDate;
  return firstDate.localeCompare(secondDate);
}

/** What "Mis viajes" shows: a featured trip, the coming ones by date and the past ones, latest first. */
export function buildTripsView(storedTrips: readonly StoredTrip[], now: Date): TripsView {
  const datedTrips = storedTrips
    .map((storedTrip) => dateTrip(storedTrip, now))
    .sort(compareByStartDate);
  const currentTrips = datedTrips.filter(({ phase }) => phase !== 'past');
  const featured = currentTrips.find(({ phase }) => phase === 'underWay') ?? currentTrips[0];
  return {
    featured: featured === undefined ? undefined : buildFeaturedTrip(featured, now),
    upcoming: currentTrips.filter((trip) => trip !== featured).map(buildTripRow),
    past: datedTrips
      .filter(({ phase }) => phase === 'past')
      .reverse()
      .map(buildTripRow),
  };
}
