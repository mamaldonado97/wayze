import { fail, succeed, type Result } from '../../shared/lib';
import type { OpeningInterval } from './openingHours';
import { MINUTES_PER_DAY, type MinutesOfDay } from './timeOfDay';

/** A stop as the AI plans it: a duration, the transfer after it and, only when it matters, a fixed time. */
export interface PlannedStopTiming {
  readonly fixedStartTime: MinutesOfDay | undefined;
  readonly durationMinutes: number;
  readonly transferMinutes: number;
  /**
   * When what the stop visits is open that day, if that is known. A stop
   * without a fixed time that would arrive before opening waits for it.
   */
  readonly openingIntervals?: readonly OpeningInterval[] | undefined;
  /**
   * The fixed time is only a wish (a meal at the usual hour): when the
   * previous stop runs later, the stop moves back instead of overlapping it.
   */
  readonly isFixedTimeFlexible?: boolean;
  /**
   * The stop must start by then (the departure, before the airport buffer),
   * in minutes since the day's midnight: past 24:00 after midnight.
   */
  readonly latestStartTime?: number | undefined;
  /** The visit must end this long before closing (a meal, before the kitchen closes). */
  readonly closingMarginMinutes?: number | undefined;
}

// A fixed time more than half a day before the running time is read as after midnight
// (a night out ending at 00:30), not as a jump back in time.
const HALF_DAY_MINUTES = MINUTES_PER_DAY / 2;

function placeOnRunningAxis(fixedStartTime: MinutesOfDay, earliestStart: number): number {
  let axisStart = fixedStartTime + Math.floor(earliestStart / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  if (axisStart < earliestStart - HALF_DAY_MINUTES) {
    axisStart += MINUTES_PER_DAY;
  }
  return axisStart;
}

/**
 * The first moment from `earliestStart` at which the whole visit fits in an
 * opening interval. Unknown hours, or no interval that fits, leave the stop
 * where it is: the opening-hours rule reports it if it is a problem.
 */
function waitUntilOpen(earliestStart: number, stop: PlannedStopTiming): number {
  if (stop.openingIntervals === undefined || earliestStart >= MINUTES_PER_DAY) {
    return earliestStart;
  }
  const fittingInterval = [...stop.openingIntervals]
    .sort((first, second) => first.startMinutes - second.startMinutes)
    .find(
      (interval) =>
        interval.endMinutes - Math.max(earliestStart, interval.startMinutes) >=
        stop.durationMinutes,
    );
  return fittingInterval === undefined
    ? earliestStart
    : Math.max(earliestStart, fittingInterval.startMinutes);
}

/** Where a stop falls on the day's running axis (past 24:00 after midnight). */
interface LaidOutStop {
  readonly axisStart: number;
  /** When the previous stop and its transfer let it start; `undefined` for the first one. */
  readonly earliestStart: number | undefined;
}

function layOutDay(
  stops: readonly PlannedStopTiming[],
): Result<LaidOutStop[], 'firstStopWithoutTime'> {
  const laidOut: LaidOutStop[] = [];
  let earliestStart: number | undefined;
  for (const stop of stops) {
    let axisStart: number;
    if (stop.fixedStartTime !== undefined) {
      axisStart =
        earliestStart === undefined
          ? stop.fixedStartTime
          : placeOnRunningAxis(stop.fixedStartTime, earliestStart);
      if (
        stop.isFixedTimeFlexible === true &&
        earliestStart !== undefined &&
        axisStart < earliestStart
      ) {
        axisStart = waitUntilOpen(earliestStart, stop);
      }
    } else if (earliestStart === undefined) {
      return fail('firstStopWithoutTime');
    } else {
      axisStart = waitUntilOpen(earliestStart, stop);
    }
    laidOut.push({ axisStart, earliestStart });
    earliestStart = axisStart + stop.durationMinutes + stop.transferMinutes;
  }
  return succeed(laidOut);
}

/**
 * Start time of every stop of a day. A stop with a fixed time starts then;
 * any other starts when the previous one ends plus its transfer, or when its
 * place opens if it would arrive earlier. A fixed time
 * earlier than that is kept as it is, so the chaining rule can report it.
 * The first stop needs a fixed time, since nothing comes before it.
 */
export function scheduleDayStops(
  stops: readonly PlannedStopTiming[],
): Result<MinutesOfDay[], 'firstStopWithoutTime'> {
  const laidOut = layOutDay(stops);
  return laidOut.ok
    ? succeed(laidOut.value.map(({ axisStart }) => axisStart % MINUTES_PER_DAY))
    : laidOut;
}

function measureLateStart(stop: PlannedStopTiming | undefined, laidOut: LaidOutStop): number {
  const { axisStart, earliestStart } = laidOut;
  const isFixed = stop?.fixedStartTime !== undefined && stop.isFixedTimeFlexible !== true;
  const lateForFixedTime =
    isFixed && earliestStart !== undefined ? Math.max(0, earliestStart - axisStart) : 0;
  const latestStart = stop?.latestStartTime;
  const lateForLatestStart = latestStart === undefined ? 0 : Math.max(0, axisStart - latestStart);
  return lateForFixedTime + lateForLatestStart;
}

/**
 * Whether the visit falls outside its known opening hours, ending
 * `closingMarginMinutes` before closing (a kitchen). Unknown hours, or a
 * place closed all day (which no time can help), never count.
 */
function isOutsideOpeningHours(stop: PlannedStopTiming | undefined, axisStart: number): boolean {
  const intervals = stop?.openingIntervals;
  if (stop === undefined || intervals === undefined || intervals.length === 0) {
    return false;
  }
  const visitEnd = Math.max(
    axisStart,
    axisStart + stop.durationMinutes - (stop.closingMarginMinutes ?? 0),
  );
  return !intervals.some(
    (interval) => axisStart >= interval.startMinutes && visitEnd <= interval.endMinutes,
  );
}

/** How a day misses its times; see {@link measureDayTimeMisses}. */
export interface DayTimeMisses {
  /**
   * Minutes, in all, by which the fixed times that cannot move (a booking, an
   * event; not a meal, which moves back) and the latest starts (the departure)
   * are missed.
   */
  readonly lateMinutes: number;
  /** Stops that fall when their place is closed (after midnight, by the day's own hours). */
  readonly stopsOutsideOpeningHours: number;
}

/** How a day misses its times. Nothing when it cannot be laid out. */
export function measureDayTimeMisses(stops: readonly PlannedStopTiming[]): DayTimeMisses {
  const laidOut = layOutDay(stops);
  if (!laidOut.ok) {
    return { lateMinutes: 0, stopsOutsideOpeningHours: 0 };
  }
  return laidOut.value.reduce(
    (misses, entry, index) => ({
      lateMinutes: misses.lateMinutes + measureLateStart(stops[index], entry),
      stopsOutsideOpeningHours:
        misses.stopsOutsideOpeningHours +
        (isOutsideOpeningHours(stops[index], entry.axisStart) ? 1 : 0),
    }),
    { lateMinutes: 0, stopsOutsideOpeningHours: 0 },
  );
}
