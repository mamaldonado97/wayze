import {
  listDayAdjustments,
  summarizeDayAdjustments,
  type DayChangesByDate,
} from '../../../domain/replanning';
import { formatTimeOfDay, listIsoDatesBetween, type IsoDate } from '../../../domain/schedule';
import {
  canTickOffStop,
  findPlace,
  findReservationForStop,
  type Bookings,
  getStopId,
  getStopsOfDate,
  type ItineraryFocus,
  type ItineraryStop,
  type MealSelections,
  type TransferMode,
  type Trip,
} from '../../../domain/trip';
import {
  es,
  formatDuration,
  formatMoney,
  formatShortDate,
  formatTimeSpan,
} from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { describeBooking } from '../../reservations';
import type { Fact, TabLink } from '../../../shared/ui';
import { getMinutesBehindPlan } from './behindPlan';
import { buildStopMapsUrl } from './nextStopDirections';
import {
  describeTransfer,
  getNotableStopTag,
  getStopDescription,
  type StopTag,
} from './stopPresentation';

/**
 * Where the travellers are today: at the stop (`underWay`) or heading to it
 * (`upcoming`). Only one stop of today has it.
 */
/**
 * The focus stop: under way, still to come (with the line «ahora» before
 * it), or still to come while running late, without the line, which would
 * read as being ahead of time.
 */
export type StopProgress = 'underWay' | 'upcoming' | 'upcomingLate';

/** Folding the stops before the current one needs at least this many: folding one saves nothing. */
export const MIN_FOLDED_STOP_COUNT = 2;

export interface StopView {
  readonly stopId: string;
  /** The id of its element in the timeline, to scroll to it. */
  readonly elementId: string;
  readonly title: string;
  /** "Visita · 1 h 15 min", or "Sin pararse · 5 min" for a stop seen on the way. */
  readonly meta: string;
  readonly startTime: string;
  readonly description: string | undefined;
  /** «De pago» or «Exterior»; free visits and meals carry none. */
  readonly tag: StopTag | undefined;
  /** Seen on the way, without stopping (ADR 0016). */
  readonly isPassingBy: boolean;
  /** Where tapping the stop leads: a visit opens its place, a meal its options. */
  readonly link: string | undefined;
  /** «Cómo llegar» in Google Maps; none once the stop is ticked off: they have left it. */
  readonly mapsUrl: string | undefined;
  readonly transferToNext: string | undefined;
  readonly transferMode: TransferMode;
  /** Visits and meals can be ticked off; arrivals, departures and the accommodation cannot. */
  readonly canBeVisited: boolean;
  readonly isVisited: boolean;
  /** For stops that need booking: "Reservado · 14:00" or "Sin reservar". */
  readonly reservation: { readonly label: string; readonly isBooked: boolean } | undefined;
  readonly progress: StopProgress | undefined;
}

export interface DayView {
  readonly date: IsoDate;
  readonly dateLabel: string;
  readonly tabs: readonly TabLink[];
  readonly facts: readonly Fact[];
  readonly stops: readonly StopView[];
  /** Today, the stop the travellers are at or heading to, if it is on this day. */
  readonly focusStop: StopView | undefined;
  /** How many stops before {@link focusStop} start folded away; 0 when none are. */
  readonly earlierStopCount: number;
}

/** Visits open their place and meals their options; other stops lead nowhere. */
function getStopLink(tripId: string, stop: ItineraryStop): string | undefined {
  if (stop.kind === 'activity') {
    return routes.place(tripId, stop.refId);
  }
  return stop.kind === 'meal' ? routes.meal(tripId, getStopId(stop)) : undefined;
}

interface DayViewParams {
  readonly trip: Trip;
  readonly tripId: string;
  readonly date: IsoDate;
  readonly visitedStopIds: readonly string[];
  readonly mealSelections: MealSelections;
  readonly bookings: Bookings;
  readonly dayChanges: DayChangesByDate;
  /** Where the travellers are; only for today, so other days show no progress. */
  readonly focus: ItineraryFocus | undefined;
  readonly now: Date;
}

function describeStopReservation(
  params: DayViewParams,
  stop: ItineraryStop,
): StopView['reservation'] {
  const { trip, mealSelections, bookings } = params;
  const reservation = findReservationForStop({ trip, stop, selections: mealSelections });
  if (reservation === undefined) {
    return undefined;
  }
  const booking = bookings[reservation.reservationId];
  return booking === undefined
    ? { label: es.reservations.notBooked, isBooked: false }
    : { label: describeBooking(booking.time), isBooked: true };
}

function describeStopMeta(stop: ItineraryStop, isPassingBy: boolean): string {
  const duration = stop.durationMinutes > 0 ? formatDuration(stop.durationMinutes) : undefined;
  if (isPassingBy && duration !== undefined) {
    return es.day.passingByMeta(duration);
  }
  return [es.stopKinds[stop.kind], duration].filter((part) => part !== undefined).join(' · ');
}

/**
 * How many stops stay folded: those folded when the day was opened, so a
 * stop ticked off now does not vanish under the finger; fewer if the
 * travellers went back (a stop unticked), never the current one.
 */
export function getFoldedStopCount(params: {
  readonly countAtOpening: number;
  readonly countNow: number;
}): number {
  const count = Math.min(params.countAtOpening, params.countNow);
  return count >= MIN_FOLDED_STOP_COUNT ? count : 0;
}

/** The id of a stop's element in the day's timeline. */
export function getStopElementId(stopId: string): string {
  return `parada-${stopId}`;
}

function getStopProgress(params: DayViewParams, stop: ItineraryStop): StopProgress | undefined {
  const { focus } = params;
  if (focus === undefined || getStopId(focus.stop) !== getStopId(stop)) {
    return undefined;
  }
  if (focus.isUnderWay) {
    return 'underWay';
  }
  return getMinutesBehindPlan(focus.minutesLate) === undefined ? 'upcoming' : 'upcomingLate';
}

function buildStopView(
  params: DayViewParams & { readonly passingByStopIds: ReadonlySet<string> },
  stop: ItineraryStop,
): StopView {
  const { trip, tripId, visitedStopIds, mealSelections } = params;
  const canBeVisited = canTickOffStop(stop);
  const isPassingBy = params.passingByStopIds.has(getStopId(stop));
  const isVisited = canBeVisited && visitedStopIds.includes(getStopId(stop));
  return {
    stopId: getStopId(stop),
    elementId: getStopElementId(getStopId(stop)),
    title: stop.title,
    meta: describeStopMeta(stop, isPassingBy),
    startTime: formatTimeOfDay(stop.startTime),
    isPassingBy,
    description: getStopDescription(trip, stop, mealSelections),
    tag: getNotableStopTag(trip, stop),
    link: getStopLink(tripId, stop),
    mapsUrl: isVisited
      ? undefined
      : buildStopMapsUrl({ trip, stop, mealSelections, now: params.now }),
    transferToNext: describeTransfer(stop.transferToNext),
    transferMode: stop.transferToNext.mode,
    canBeVisited,
    isVisited,
    reservation: describeStopReservation(params, stop),
    progress: getStopProgress(params, stop),
  };
}

function sumPaidTickets(trip: Trip, stops: readonly ItineraryStop[]): number {
  return stops
    .filter((stop) => stop.kind === 'activity')
    .map((stop) => findPlace(trip, stop.refId))
    .reduce(
      (total, place) => total + (place?.recommendation === 'pay' ? (place.adultPrice ?? 0) : 0),
      0,
    );
}

function buildFacts(trip: Trip, date: IsoDate, stops: readonly ItineraryStop[]): Fact[] {
  const firstStop = stops.at(0);
  const lastStop = stops.at(-1);
  const sunset = trip.days.find((day) => day.date === date)?.sunset;
  const visitCount = stops.filter(
    (stop) => stop.kind === 'activity' || stop.kind === 'meal',
  ).length;
  return [
    {
      label: es.day.facts.schedule,
      value:
        firstStop === undefined || lastStop === undefined
          ? es.day.noSchedule
          : formatTimeSpan(firstStop.startTime, lastStop.endTime),
    },
    { label: es.day.facts.stops, value: String(visitCount) },
    {
      label: es.day.facts.sunset,
      value: sunset === undefined ? es.day.noSchedule : formatTimeOfDay(sunset),
    },
    {
      label: es.day.facts.tickets,
      value: formatMoney(sumPaidTickets(trip, stops), trip.overview.currency),
    },
  ];
}

function listPassingByStopIds({ dayChanges, date }: DayViewParams): ReadonlySet<string> {
  const { modeByStopId } = summarizeDayAdjustments(listDayAdjustments(dayChanges, date));
  return new Set(
    [...modeByStopId].filter(([, mode]) => mode === 'passingBy').map(([stopId]) => stopId),
  );
}

/**
 * Everything the Day screen shows for one date of the trip. `trip` is the
 * adjusted one: its times already follow the day changes, skipped stops left out.
 */
export function buildDayView(params: DayViewParams): DayView {
  const { trip, tripId, date } = params;
  const stops = getStopsOfDate(trip, date);
  const tabs = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate).map(
    (tripDate, index) => ({
      to: routes.day(tripId, tripDate),
      label: es.day.tabLabel(index + 1),
      detail: formatShortDate(tripDate),
    }),
  );
  const passingByStopIds = listPassingByStopIds(params);
  const stopViews = stops.map((stop) => buildStopView({ ...params, passingByStopIds }, stop));
  const focusIndex = stopViews.findIndex((stop) => stop.progress !== undefined);
  return {
    date,
    dateLabel: formatShortDate(date),
    tabs,
    facts: buildFacts(trip, date, stops),
    stops: stopViews,
    focusStop: stopViews[focusIndex],
    earlierStopCount: focusIndex >= MIN_FOLDED_STOP_COUNT ? focusIndex : 0,
  };
}

/** Whether a route date belongs to the trip. */
export function isTripDate(trip: Trip, date: string): date is IsoDate {
  return (
    date >= trip.overview.startDate &&
    date <= trip.overview.endDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(date)
  );
}
