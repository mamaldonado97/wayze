import { getLocalDateTimeInZone, getMinutesSinceDate, type IsoDate } from '../schedule';
import { canTickOffStop } from '../trip';
import type { ScheduledStop } from './rescheduleDay';

/** Delays are estimated and chosen in steps of this many minutes. */
export const DELAY_STEP_MINUTES = 5;

/** What «Voy tarde» starts from: where the travellers are, and how late the clock says they are. */
export interface DelayContext {
  /** The stop under way, or the next one when none has started; the delay is added after it. */
  readonly stop: ScheduledStop;
  /** Whether `stop` is under way (it has started) rather than still to come. */
  readonly isUnderWay: boolean;
  /**
   * Minutes between the end `stop` has now and the clock, rounded to
   * {@link DELAY_STEP_MINUTES}; `undefined` when the clock shows no delay,
   * which includes still reaching the next stop on time.
   */
  readonly estimatedMinutes: number | undefined;
}

/**
 * Past the end of `stop`, they are only late if setting off now they no longer
 * reach `next` on time: until then they may be on the way, or have time to spare.
 */
function estimateMinutesLate(params: {
  readonly stop: ScheduledStop;
  readonly next: ScheduledStop | undefined;
  readonly nowMinutes: number;
}): number | undefined {
  const { stop, next, nowMinutes } = params;
  const isInTimeForNext =
    next === undefined || nowMinutes + stop.transferToNext.minutes <= next.start;
  if (isInTimeForNext) {
    return undefined;
  }
  const rounded = Math.round((nowMinutes - stop.end) / DELAY_STEP_MINUTES) * DELAY_STEP_MINUTES;
  return rounded > 0 ? rounded : undefined;
}

/**
 * The stop the travellers are at. By the clock it is the last one that has
 * started; but visits are ticked off in order, so once some are, the first
 * stop still to tick that the clock has passed is where they really are.
 */
function findStopUnderWay(params: {
  readonly scheduledStops: readonly ScheduledStop[];
  readonly nowMinutes: number;
  readonly visitedStopIds: readonly string[];
}): ScheduledStop | undefined {
  const started = params.scheduledStops.filter((scheduled) => scheduled.start <= params.nowMinutes);
  const visited = new Set(params.visitedStopIds);
  const hasTickedAny = params.scheduledStops.some((scheduled) =>
    visited.has(scheduled.stop.stopId),
  );
  const firstNotTicked = started.find(
    (scheduled) => canTickOffStop(scheduled.stop) && !visited.has(scheduled.stop.stopId),
  );
  return hasTickedAny && firstNotTicked !== undefined ? firstNotTicked : started.at(-1);
}

/**
 * Where a delay applies on `date` at `now`, by the destination's clock (the
 * trip's time zone, not the phone's). `undefined` when the day has no stops.
 */
export function getDelayContext(params: {
  readonly scheduledStops: readonly ScheduledStop[];
  readonly date: IsoDate;
  readonly now: Date;
  readonly timeZone: string;
  /** The stops this person ticked off, to tell where they are when running late. */
  readonly visitedStopIds?: readonly string[];
}): DelayContext | undefined {
  const { scheduledStops, date, now, timeZone, visitedStopIds = [] } = params;
  const nowMinutes = getMinutesSinceDate(getLocalDateTimeInZone(now, timeZone), date);
  const underWay = findStopUnderWay({ scheduledStops, nowMinutes, visitedStopIds });
  if (underWay !== undefined) {
    return {
      stop: underWay,
      isUnderWay: true,
      estimatedMinutes: estimateMinutesLate({
        stop: underWay,
        next: scheduledStops[scheduledStops.indexOf(underWay) + 1],
        nowMinutes,
      }),
    };
  }
  const first = scheduledStops[0];
  return first === undefined
    ? undefined
    : { stop: first, isUnderWay: false, estimatedMinutes: undefined };
}
