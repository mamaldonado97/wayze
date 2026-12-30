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
   * How long a flexible stop that runs late may wait for its place to open.
   * A longer wait is another service (lunch turned into dinner), so the stop
   * stays put for the opening-hours rule to report.
   */
  readonly maximumWaitMinutes?: number | undefined;
  /**
   * By how much a fixed time nobody has booked may be missed: the stop then
   * starts that little later instead of overlapping the previous one.
   */
  readonly lateToleranceMinutes?: number | undefined;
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
        stop.durationMinutes - (stop.closingMarginMinutes ?? 0),
    );
  return fittingInterval === undefined
    ? earliestStart
    : Math.max(earliestStart, fittingInterval.startMinutes);
}

/**
 * Where a stop goes when the previous one ends after its fixed time: a
 * flexible one moves back; another moves only within its tolerance, and only
 * if it is still open and in time. Otherwise it keeps its time, so the
 * chaining rule reports it.
 */
function settleOverlappedStart(
  stop: PlannedStopTiming,
  fixedStart: number,
  earliestStart: number,
): number {
  if (stop.isFixedTimeFlexible === true) {
    const openStart = waitUntilOpen(earliestStart, stop);
    const isWaitTooLong =
      stop.maximumWaitMinutes !== undefined && openStart - earliestStart > stop.maximumWaitMinutes;
    return isWaitTooLong ? earliestStart : openStart;
  }
  const canStartLate =
    earliestStart - fixedStart <= (stop.lateToleranceMinutes ?? 0) &&
    earliestStart <= (stop.latestStartTime ?? Infinity) &&
    !isOutsideOpeningHours(stop, earliestStart);
  return canStartLate ? earliestStart : fixedStart;
}

/** Where a stop falls on the day's running axis (past 24:00 after midnight). */
interface LaidOutStop {
  readonly axisStart: number;
  /** By how much the previous stop overruns a fixed time that is not flexible, tolerated or not. */
  readonly overrunMinutes: number;
}

function layOutDay(
  stops: readonly PlannedStopTiming[],
): Result<LaidOutStop[], 'firstStopWithoutTime'> {
  const laidOut: LaidOutStop[] = [];
  let earliestStart: number | undefined;
  for (const stop of stops) {
    let axisStart: number;
    let overrunMinutes = 0;
    if (stop.fixedStartTime !== undefined) {
      axisStart =
        earliestStart === undefined
          ? stop.fixedStartTime
          : placeOnRunningAxis(stop.fixedStartTime, earliestStart);
      if (earliestStart !== undefined && axisStart < earliestStart) {
        overrunMinutes = stop.isFixedTimeFlexible === true ? 0 : earliestStart - axisStart;
        axisStart = settleOverlappedStart(stop, axisStart, earliestStart);
      }
    } else if (earliestStart === undefined) {
      return fail('firstStopWithoutTime');
    } else {
      axisStart = waitUntilOpen(earliestStart, stop);
    }
    laidOut.push({ axisStart, overrunMinutes });
    earliestStart = axisStart + stop.durationMinutes + stop.transferMinutes;
  }
  return succeed(laidOut);
}

/**
 * Start time of every stop of a day. A stop with a fixed time starts then;
 * any other starts when the previous one ends plus its transfer, or when its
 * place opens if it would arrive earlier. A fixed time earlier than that is
 * settled by {@link settleOverlappedStart}.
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
  const latestStart = stop?.latestStartTime;
  const lateForLatestStart =
    latestStart === undefined ? 0 : Math.max(0, laidOut.axisStart - latestStart);
  return laidOut.overrunMinutes + lateForLatestStart;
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
