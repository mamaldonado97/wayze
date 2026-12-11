import { MEAL_CLOSING_MARGIN_MINUTES, type OpeningInterval } from '../schedule';
import type { Coordinates, StopKind, TicketRecommendation, TransferMode } from '../trip';
import {
  MIN_MEAL_MINUTES,
  summarizeDayAdjustments,
  type DayAdjustment,
  type DayDecisions,
  type StopMode,
} from './dayAdjustments';
import { joinLegs } from './joinLegs';
import type { StopMoment } from './stopMoment';

/** How long a stop seen on the way takes: a look without stopping. */
export const PASSING_BY_MINUTES = 5;

export interface Leg {
  readonly mode: TransferMode;
  readonly minutes: number;
}

/** A leg the app worked out itself (after leaving a stop out or changing restaurant), shown with «≈». */
export interface ScheduledLeg extends Leg {
  readonly isEstimated: boolean;
}

/** Another restaurant the meal could go to, with its hours on that date. */
export interface MealAlternative {
  readonly restaurantId: string;
  /** `undefined` when unknown or open all day; empty when closed. */
  readonly openingIntervals: readonly OpeningInterval[] | undefined;
}

/**
 * A stop as the plan has it. Times are minutes from the day's midnight, past
 * 1440 for what happens after midnight, so they always grow along the day.
 */
export interface PlannedStop {
  readonly stopId: string;
  readonly kind: StopKind;
  readonly plannedStart: number;
  readonly durationMinutes: number;
  /** Estimated when a meal went to another restaurant than the plan's. */
  readonly transferToNext: Leg & Partial<Pick<ScheduledLeg, 'isEstimated'>>;
  readonly coordinates: Coordinates | undefined;
  /** When the place (or the meal's chosen restaurant) is open: `undefined` if unknown or always. */
  readonly openingIntervals: readonly OpeningInterval[] | undefined;
  readonly recommendation: TicketRecommendation | undefined;
  readonly isMustSee: boolean;
  /** Booked, with or without a time: a commitment the app only offers to drop as a last resort. */
  readonly hasBooking: boolean;
  readonly mealAlternatives: readonly MealAlternative[];
  /** The sunset or the event it is planned for. */
  readonly moment?: StopMoment | undefined;
}

export interface DayScheduleInput {
  readonly stops: readonly PlannedStop[];
  /** Stops that keep their time whatever happens: bookings with a time, the arrival. */
  readonly fixedStartByStopId: ReadonlyMap<string, number>;
  /**
   * Stops that may start later than planned, but no later than this: the
   * departure, which the flight (minus the airport buffer) caps.
   */
  readonly latestStartByStopId: ReadonlyMap<string, number>;
  readonly adjustments: readonly DayAdjustment[];
}

export interface ScheduledStop {
  readonly stop: PlannedStop;
  readonly start: number;
  /** Includes the delay reported at this stop and, at a fixed time missed, how late they arrive. */
  readonly end: number;
  readonly mode: Exclude<StopMode, 'skipped'>;
  /** It has a fixed time or a latest start: it never moves to make room. */
  readonly isAnchor: boolean;
  /** Minutes later (positive) or earlier than planned. */
  readonly shiftMinutes: number;
  readonly transferToNext: ScheduledLeg;
}

/** Time with nothing to do before a stop with a fixed time or a latest start. */
export interface FreeGap {
  readonly beforeStopId: string;
  readonly start: number;
  readonly minutes: number;
}

/** Minutes to spare before a fixed time or a latest start: how much later the day could run. */
export interface TimeMargin {
  readonly anchorStopId: string;
  readonly minutes: number;
}

/** Minutes missing to reach a fixed time or a latest start, and the flexible stops that lead to it. */
export interface ScheduleDeficit {
  readonly anchorStopId: string;
  readonly minutes: number;
  readonly segmentStopIds: readonly string[];
}

/** A meal whose restaurant is no longer open for the whole meal, with the options that are. */
export interface MealAvailabilityWarning {
  readonly stopId: string;
  readonly openAlternativeIds: readonly string[];
}

/** A visit the day now reaches after the sunset or the event it was planned for. */
export interface MissedMoment {
  readonly stopId: string;
  readonly moment: StopMoment;
  readonly start: number;
}

export interface DayScheduleResult {
  readonly scheduledStops: readonly ScheduledStop[];
  readonly skippedStopIds: readonly string[];
  readonly freeGaps: readonly FreeGap[];
  readonly margins: readonly TimeMargin[];
  readonly deficits: readonly ScheduleDeficit[];
  /** Moved visits that no longer fit in their place's opening hours. */
  readonly openingHourWarningStopIds: readonly string[];
  readonly mealWarnings: readonly MealAvailabilityWarning[];
  readonly missedMoments: readonly MissedMoment[];
}

interface MutableScheduledStop extends Omit<ScheduledStop, 'transferToNext'> {
  transferToNext: ScheduledLeg;
}

interface RunningDay {
  readonly placed: MutableScheduledStop[];
  readonly skippedStopIds: string[];
  readonly freeGaps: FreeGap[];
  readonly margins: TimeMargin[];
  readonly deficits: ScheduleDeficit[];
  segmentStopIds: string[];
  /** Stops left out since the last one placed, whose legs are still to be joined. */
  skippedSincePlaced: PlannedStop[];
  /** Delay reported at skipped stops, still to be passed on. */
  carriedDelay: number;
}

/**
 * Only visits can be seen on the way, and only visits and meals left out. A
 * booking with a time is left out only by giving up that very time.
 */
function getStopMode(
  stop: PlannedStop,
  fixedStart: number | undefined,
  decisions: DayDecisions,
): StopMode {
  if (stop.kind !== 'activity' && stop.kind !== 'meal') {
    return 'normal';
  }
  if (fixedStart !== undefined) {
    return decisions.givenUpStartByStopId.get(stop.stopId) === fixedStart ? 'skipped' : 'normal';
  }
  const mode = decisions.modeByStopId.get(stop.stopId) ?? 'normal';
  return stop.kind === 'meal' && mode === 'passingBy' ? 'normal' : mode;
}

function getEffectiveDuration(stop: PlannedStop, mode: StopMode, decisions: DayDecisions): number {
  if (mode === 'passingBy') {
    return Math.min(PASSING_BY_MINUTES, stop.durationMinutes);
  }
  const mealMinutes =
    stop.kind === 'meal' ? decisions.mealMinutesByStopId.get(stop.stopId) : undefined;
  return mealMinutes === undefined
    ? stop.durationMinutes
    : Math.min(stop.durationMinutes, Math.max(MIN_MEAL_MINUTES, mealMinutes));
}

/** When the next stop could start at the earliest; `undefined` before the first one. */
function getEarliestStart(day: RunningDay): number | undefined {
  const previous = day.placed.at(-1);
  return previous === undefined
    ? undefined
    : previous.end + previous.transferToNext.minutes + day.carriedDelay;
}

function skipStop(day: RunningDay, stop: PlannedStop, decisions: DayDecisions): void {
  day.skippedStopIds.push(stop.stopId);
  day.carriedDelay += decisions.delayByStopId.get(stop.stopId) ?? 0;
  day.skippedSincePlaced.push(stop);
}

/** Leaving stops out joins the legs around them, up to `next` (`undefined` at the end of the day). */
function joinSkippedLegs(day: RunningDay, next: PlannedStop | undefined): void {
  const skipped = day.skippedSincePlaced;
  day.skippedSincePlaced = [];
  const previous = day.placed.at(-1);
  if (previous === undefined || skipped.length === 0) {
    return;
  }
  const leg = joinLegs(
    [previous.transferToNext, ...skipped.map((stop) => stop.transferToNext)],
    [previous.stop, ...skipped, next].map((stop) => stop?.coordinates),
  );
  previous.transferToNext = { ...leg, isEstimated: true };
}

/**
 * How late the travellers reach a stop that cannot wait for them. What comes
 * after it runs that late too; nothing comes after the departure.
 */
function getLateArrivalMinutes(day: RunningDay, stop: PlannedStop, start: number): number {
  return stop.kind === 'departure' ? 0 : Math.max(0, (getEarliestStart(day) ?? start) - start);
}

/**
 * Reaching a stop that cannot move to make room: free time before its
 * `start`, and either the margin or the minutes missing to make its `limit`.
 */
function reachAnchor(
  day: RunningDay,
  stop: PlannedStop,
  times: { readonly start: number; readonly limit: number },
): void {
  const earliestStart = getEarliestStart(day);
  if (earliestStart !== undefined) {
    if (earliestStart < times.start) {
      day.freeGaps.push({
        beforeStopId: stop.stopId,
        start: earliestStart,
        minutes: times.start - earliestStart,
      });
    }
    if (earliestStart > times.limit) {
      day.deficits.push({
        anchorStopId: stop.stopId,
        minutes: earliestStart - times.limit,
        segmentStopIds: day.segmentStopIds,
      });
    } else {
      day.margins.push({ anchorStopId: stop.stopId, minutes: times.limit - earliestStart });
    }
  }
  day.segmentStopIds = [];
}

/**
 * When a stop starts: a fixed time as it is; any other follows the previous
 * stop and its transfer, never earlier than planned and never past its latest start.
 */
function startStop(day: RunningDay, stop: PlannedStop, input: DayScheduleInput): number {
  const fixedStart = input.fixedStartByStopId.get(stop.stopId);
  if (fixedStart !== undefined) {
    reachAnchor(day, stop, { start: fixedStart, limit: fixedStart });
    return fixedStart;
  }
  const followingStart = Math.max(stop.plannedStart, getEarliestStart(day) ?? stop.plannedStart);
  const latestStart = input.latestStartByStopId.get(stop.stopId);
  if (latestStart === undefined) {
    day.segmentStopIds.push(stop.stopId);
    return followingStart;
  }
  const start = Math.min(followingStart, latestStart);
  reachAnchor(day, stop, { start, limit: latestStart });
  return start;
}

function isAnchorStop(stop: PlannedStop, input: DayScheduleInput): boolean {
  return input.fixedStartByStopId.has(stop.stopId) || input.latestStartByStopId.has(stop.stopId);
}

function placeStop(params: {
  readonly day: RunningDay;
  readonly stop: PlannedStop;
  readonly input: DayScheduleInput;
  readonly decisions: DayDecisions;
}): void {
  const { day, stop, input, decisions } = params;
  const mode = getStopMode(stop, input.fixedStartByStopId.get(stop.stopId), decisions);
  if (mode === 'skipped') {
    skipStop(day, stop, decisions);
    return;
  }
  joinSkippedLegs(day, stop);
  const start = startStop(day, stop, input);
  const lateArrival = getLateArrivalMinutes(day, stop, start);
  const duration = getEffectiveDuration(stop, mode, decisions);
  day.placed.push({
    stop,
    start,
    end: start + lateArrival + duration + (decisions.delayByStopId.get(stop.stopId) ?? 0),
    mode,
    isAnchor: isAnchorStop(stop, input),
    shiftMinutes: start - stop.plannedStart,
    transferToNext: {
      ...stop.transferToNext,
      isEstimated: stop.transferToNext.isEstimated ?? false,
    },
  });
  day.carriedDelay = 0;
}

interface VisitTimes {
  readonly start: number;
  readonly end: number;
}

function fitsOpeningHours(
  intervals: readonly OpeningInterval[] | undefined,
  visit: VisitTimes,
): boolean {
  return (
    intervals === undefined ||
    intervals.some(
      (interval) => visit.start >= interval.startMinutes && visit.end <= interval.endMinutes,
    )
  );
}

/** A meal may run a little past closing time, as when importing the trip. */
function fitsMealHours(
  intervals: readonly OpeningInterval[] | undefined,
  { start, end }: VisitTimes,
): boolean {
  return fitsOpeningHours(intervals, {
    start,
    end: Math.max(start, end - MEAL_CLOSING_MARGIN_MINUTES),
  });
}

/**
 * Only what the replanning changed is checked: the plan's own times were
 * already accepted. A booking changes its stop when it is at another time; a
 * stop with only a latest start is judged as a deficit instead.
 */
function hasChanged(scheduled: ScheduledStop, input: DayScheduleInput): boolean {
  if (scheduled.isAnchor) {
    return scheduled.shiftMinutes !== 0 && input.fixedStartByStopId.has(scheduled.stop.stopId);
  }
  return (
    scheduled.mode === 'normal' &&
    (scheduled.shiftMinutes !== 0 ||
      scheduled.end - scheduled.start !== scheduled.stop.durationMinutes)
  );
}

/** A booked visit is judged at its booked time: arriving late for it is a deficit. */
function getVisitTimes({ start, end, stop, isAnchor }: ScheduledStop): VisitTimes {
  return { start, end: isAnchor ? start + stop.durationMinutes : end };
}

function checkOpeningHours(scheduledStops: readonly ScheduledStop[], input: DayScheduleInput) {
  const openingHourWarningStopIds: string[] = [];
  const mealWarnings: MealAvailabilityWarning[] = [];
  for (const scheduled of scheduledStops.filter((stop) => hasChanged(stop, input))) {
    const visit = getVisitTimes(scheduled);
    const fitsHours = scheduled.stop.kind === 'meal' ? fitsMealHours : fitsOpeningHours;
    if (fitsHours(scheduled.stop.openingIntervals, visit)) {
      continue;
    }
    if (scheduled.stop.kind === 'meal') {
      const openAlternativeIds = scheduled.stop.mealAlternatives
        .filter((alternative) => fitsMealHours(alternative.openingIntervals, visit))
        .map((alternative) => alternative.restaurantId);
      mealWarnings.push({ stopId: scheduled.stop.stopId, openAlternativeIds });
    } else if (scheduled.stop.kind === 'activity') {
      openingHourWarningStopIds.push(scheduled.stop.stopId);
    }
  }
  return { openingHourWarningStopIds, mealWarnings };
}

function listMissedMoments(scheduledStops: readonly ScheduledStop[]): MissedMoment[] {
  return scheduledStops.flatMap(({ stop, start, isAnchor }) =>
    stop.moment === undefined || isAnchor || start <= stop.moment.time
      ? []
      : [{ stopId: stop.stopId, moment: stop.moment, start }],
  );
}

/**
 * The day as it will really go, from the plan and the travellers' adjustments.
 * Fixed times (bookings, arrival) never move and the departure never goes
 * past its latest start; flexible stops follow the previous one and its
 * transfer, never earlier than planned; skipped stops leave the day. Nothing
 * is shortened to fit: when a fixed time cannot be reached, the missing
 * minutes are reported as a deficit for the travellers to resolve
 * (`listRecoverableStops`), and the rest of the day runs that late.
 */
export function rescheduleDay(input: DayScheduleInput): DayScheduleResult {
  const decisions = summarizeDayAdjustments(input.adjustments);
  const day: RunningDay = {
    placed: [],
    skippedStopIds: [],
    freeGaps: [],
    margins: [],
    deficits: [],
    segmentStopIds: [],
    skippedSincePlaced: [],
    carriedDelay: 0,
  };
  for (const stop of input.stops) {
    placeStop({ day, stop, input, decisions });
  }
  joinSkippedLegs(day, undefined);
  return {
    scheduledStops: day.placed,
    skippedStopIds: day.skippedStopIds,
    freeGaps: day.freeGaps,
    margins: day.margins,
    deficits: day.deficits,
    ...checkOpeningHours(day.placed, input),
    missedMoments: listMissedMoments(day.placed),
  };
}
