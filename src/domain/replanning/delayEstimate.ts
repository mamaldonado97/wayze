import { getLocalDateTimeInZone, getMinutesSinceDate, type IsoDate } from '../schedule';
import { canTickOffStop, type StopVisitTimes } from '../trip';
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
 * reach `next` on time: until then they may be on the way, or have time to
 * spare. `leaveMinutes` is when they will leave `stop`: now, or later when
 * they reached it late (see {@link estimateLeaveMinutes}).
 */
function estimateMinutesLate(params: {
  readonly stop: ScheduledStop;
  readonly next: ScheduledStop | undefined;
  readonly leaveMinutes: number;
}): number | undefined {
  const { stop, next, leaveMinutes } = params;
  const isInTimeForNext =
    next === undefined || leaveMinutes + stop.transferToNext.minutes <= next.start;
  if (isInTimeForNext) {
    return undefined;
  }
  const rounded = Math.round((leaveMinutes - stop.end) / DELAY_STEP_MINUTES) * DELAY_STEP_MINUTES;
  return rounded > 0 ? rounded : undefined;
}

/**
 * When the travellers will leave `stop`. Ticking the stop before it off is
 * leaving that one, so they reached `stop` after the leg from it: if that was
 * late, they still have all of `stop` to do. Without a time for that tick,
 * they leave now.
 */
function estimateLeaveMinutes(params: {
  readonly scheduledStops: readonly ScheduledStop[];
  readonly stop: ScheduledStop;
  readonly date: IsoDate;
  readonly nowMinutes: number;
  readonly timeZone: string;
  readonly visitTimes: StopVisitTimes;
}): number {
  const { stop, nowMinutes } = params;
  const before = params.scheduledStops[params.scheduledStops.indexOf(stop) - 1];
  const visitedAt = before === undefined ? undefined : params.visitTimes[before.stop.stopId];
  const visitedAtDate = visitedAt === undefined ? undefined : new Date(visitedAt);
  if (
    before === undefined ||
    visitedAtDate === undefined ||
    Number.isNaN(visitedAtDate.getTime())
  ) {
    return nowMinutes;
  }
  const leftBeforeMinutes = getMinutesSinceDate(
    getLocalDateTimeInZone(visitedAtDate, params.timeZone),
    params.date,
  );
  const startMinutes = Math.max(stop.start, leftBeforeMinutes + before.transferToNext.minutes);
  return Math.max(nowMinutes, startMinutes + stop.end - stop.start);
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
  /** When they were ticked off, to tell when the travellers reached the stop they are at. */
  readonly visitTimes?: StopVisitTimes | undefined;
}): DelayContext | undefined {
  const { scheduledStops, date, now, timeZone, visitedStopIds = [], visitTimes = {} } = params;
  const nowMinutes = getMinutesSinceDate(getLocalDateTimeInZone(now, timeZone), date);
  const underWay = findStopUnderWay({ scheduledStops, nowMinutes, visitedStopIds });
  if (underWay !== undefined) {
    return {
      stop: underWay,
      isUnderWay: true,
      estimatedMinutes: estimateMinutesLate({
        stop: underWay,
        next: scheduledStops[scheduledStops.indexOf(underWay) + 1],
        leaveMinutes: estimateLeaveMinutes({
          scheduledStops,
          stop: underWay,
          date,
          nowMinutes,
          timeZone,
          visitTimes,
        }),
      }),
    };
  }
  const first = scheduledStops[0];
  return first === undefined
    ? undefined
    : { stop: first, isUnderWay: false, estimatedMinutes: undefined };
}
