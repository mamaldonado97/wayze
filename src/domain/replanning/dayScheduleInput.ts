import {
  getMinutesSinceDate,
  MINUTES_PER_DAY,
  parseTimeOfDay,
  type IsoDate,
  type OpeningHoursByDate,
  type OpeningInterval,
} from '../schedule';
import {
  findPlace,
  findReservationForStop,
  findRestaurant,
  getDepartureBufferMinutes,
  getSelectedMealOptionId,
  getStopCoordinates,
  getStopId,
  getStopsOfDate,
  type Bookings,
  type ItineraryStop,
  type MealSelections,
  type Trip,
} from '../trip';
import type { DayAdjustment } from './dayAdjustments';
import type { DayScheduleInput, MealAlternative, PlannedStop } from './rescheduleDay';

const HALF_DAY_MINUTES = MINUTES_PER_DAY / 2;

/** The same clock time on the day axis, in the day closest to `reference` (00:30 after 23:00 is 1470). */
function placeNear(minutesOfDay: number, reference: number): number {
  const dayOffset = Math.round((reference - minutesOfDay) / MINUTES_PER_DAY);
  const placed = minutesOfDay + dayOffset * MINUTES_PER_DAY;
  return placed < reference - HALF_DAY_MINUTES ? placed + MINUTES_PER_DAY : placed;
}

/** Start of each stop on the day axis: times after midnight go past 1440. */
function listPlannedStarts(stops: readonly ItineraryStop[]): number[] {
  const starts: number[] = [];
  for (const stop of stops) {
    const previous = starts.at(-1);
    starts.push(previous === undefined ? stop.startTime : placeNear(stop.startTime, previous));
  }
  return starts;
}

function getOpeningIntervals(
  openingHours: OpeningHoursByDate | undefined,
  date: IsoDate,
): readonly OpeningInterval[] | undefined {
  const hours = openingHours?.find((entry) => entry.date === date)?.hours;
  if (hours === undefined || hours.kind === 'openAllDay') {
    return undefined;
  }
  return hours.kind === 'closed' ? [] : hours.intervals;
}

interface StopContext {
  readonly trip: Trip;
  readonly mealSelections: MealSelections;
  readonly bookings: Bookings;
}

/** A place seen only from outside has no opening hours to respect. */
function getStopOpeningIntervals(context: StopContext, stop: ItineraryStop) {
  if (stop.kind === 'activity') {
    const place = findPlace(context.trip, stop.refId);
    return place?.recommendation === 'exteriorOnly'
      ? undefined
      : getOpeningIntervals(place?.openingHours, stop.date);
  }
  if (stop.kind === 'meal') {
    const restaurantId = getSelectedMealOptionId(stop, context.mealSelections);
    return getOpeningIntervals(findRestaurant(context.trip, restaurantId)?.openingHours, stop.date);
  }
  return undefined;
}

function listMealAlternatives(context: StopContext, stop: ItineraryStop): MealAlternative[] {
  const selectedId = getSelectedMealOptionId(stop, context.mealSelections);
  return stop.mealOptionIds
    .filter((restaurantId) => restaurantId !== selectedId)
    .map((restaurantId) => ({
      restaurantId,
      openingIntervals: getOpeningIntervals(
        findRestaurant(context.trip, restaurantId)?.openingHours,
        stop.date,
      ),
    }));
}

/**
 * The booking that fixes this stop, if any. A place visited twice is booked
 * for its first visit only, the one `listReservations` dates the booking by.
 */
function findStopBooking(context: StopContext, stop: ItineraryStop) {
  const reservation = findReservationForStop({
    trip: context.trip,
    stop,
    selections: context.mealSelections,
  });
  const isFirstVisit = reservation?.date === stop.date && reservation.startTime === stop.startTime;
  return reservation === undefined || !isFirstVisit
    ? undefined
    : context.bookings[reservation.reservationId];
}

function buildPlannedStop(
  context: StopContext,
  stop: ItineraryStop,
  plannedStart: number,
): PlannedStop {
  const place = stop.kind === 'activity' ? findPlace(context.trip, stop.refId) : undefined;
  return {
    stopId: getStopId(stop),
    kind: stop.kind,
    plannedStart,
    durationMinutes: stop.durationMinutes,
    transferToNext: { mode: stop.transferToNext.mode, minutes: stop.transferToNext.minutes },
    coordinates: getStopCoordinates(context.trip, stop, context.mealSelections),
    openingIntervals: getStopOpeningIntervals(context, stop),
    recommendation: place?.recommendation,
    // The plan does not mark must-see places yet.
    isMustSee: false,
    hasBooking: findStopBooking(context, stop) !== undefined,
    mealAlternatives: stop.kind === 'meal' ? listMealAlternatives(context, stop) : [],
  };
}

interface StopAtPlannedStart {
  readonly context: StopContext;
  readonly stop: ItineraryStop;
  readonly plannedStart: number;
}

/** The time a stop cannot move from: the arrival, or a booking with a time. */
function getFixedStart({ context, stop, plannedStart }: StopAtPlannedStart): number | undefined {
  if (stop.kind === 'arrival') {
    return plannedStart;
  }
  const bookedTime = findStopBooking(context, stop)?.time;
  const parsedTime = bookedTime === undefined ? undefined : parseTimeOfDay(bookedTime);
  return parsedTime?.ok === true ? placeNear(parsedTime.value, plannedStart) : undefined;
}

/**
 * The latest the departure can start: the airport buffer before the flight
 * (by car, when the travellers leave). A plan that already starts later is
 * taken as it is: replanning does not judge the plan.
 */
function getLatestStart({ context, stop, plannedStart }: StopAtPlannedStart): number | undefined {
  if (stop.kind !== 'departure') {
    return undefined;
  }
  const { travel } = context.trip.overview;
  const latestStart =
    getMinutesSinceDate(travel.departure.dateTime, stop.date) - getDepartureBufferMinutes(travel);
  return Math.max(plannedStart, latestStart);
}

/**
 * What `rescheduleDay` needs for one date of a trip: its stops as planned,
 * the times that cannot move, and the travellers' adjustments to that day.
 */
export function buildDayScheduleInput(params: {
  readonly trip: Trip;
  readonly date: IsoDate;
  readonly mealSelections: MealSelections;
  readonly bookings: Bookings;
  readonly adjustments: readonly DayAdjustment[];
}): DayScheduleInput {
  const { date, adjustments } = params;
  const context: StopContext = params;
  const stops = getStopsOfDate(params.trip, date);
  const plannedStarts = listPlannedStarts(stops);
  const fixedStartByStopId = new Map<string, number>();
  const latestStartByStopId = new Map<string, number>();
  const plannedStops = stops.map((stop, index) => {
    const timing: StopAtPlannedStart = {
      context,
      stop,
      plannedStart: plannedStarts[index] ?? stop.startTime,
    };
    const fixedStart = getFixedStart(timing);
    const latestStart = getLatestStart(timing);
    if (fixedStart !== undefined) {
      fixedStartByStopId.set(getStopId(stop), fixedStart);
    }
    if (latestStart !== undefined) {
      latestStartByStopId.set(getStopId(stop), latestStart);
    }
    return buildPlannedStop(context, stop, timing.plannedStart);
  });
  return { stops: plannedStops, fixedStartByStopId, latestStartByStopId, adjustments };
}
