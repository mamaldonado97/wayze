import type { OpeningInterval } from '../schedule';
import type { Coordinates, StopKind, TicketRecommendation, TransferMode } from '../trip';
import {
  MIN_MEAL_MINUTES,
  summarizeDayAdjustments,
  type DayAdjustment,
  type DayDecisions,
  type StopMode,
} from './dayAdjustments';

/** How long a stop seen on the way takes: a look without stopping. */
export const PASSING_BY_MINUTES = 5;

export interface Leg {
  readonly mode: TransferMode;
  readonly minutes: number;
}

/** A leg the app worked out itself (after leaving a stop out), shown with «≈». */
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
  readonly transferToNext: Leg;
  readonly coordinates: Coordinates | undefined;
  /** When the place (or the meal's chosen restaurant) is open: `undefined` if unknown or always. */
  readonly openingIntervals: readonly OpeningInterval[] | undefined;
  readonly recommendation: TicketRecommendation | undefined;
  readonly isMustSee: boolean;
  /** Booked, with or without a time: a commitment the app never offers to drop. */
  readonly hasBooking: boolean;
  readonly mealAlternatives: readonly MealAlternative[];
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
  /** Includes the delay reported at this stop. */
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

export interface DayScheduleResult {
  readonly scheduledStops: readonly ScheduledStop[];
  readonly skippedStopIds: readonly string[];
  readonly freeGaps: readonly FreeGap[];
  readonly margins: readonly TimeMargin[];
  readonly deficits: readonly ScheduleDeficit[];
  /** Moved visits that no longer fit in their place's opening hours. */
  readonly openingHourWarningStopIds: readonly string[];
  readonly mealWarnings: readonly MealAvailabilityWarning[];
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
  /** Delay reported at skipped stops, still to be passed on. */
  carriedDelay: number;
}

/** Only visits that are not fixed can be seen on the way or left out. */
function getStopMode(stop: PlannedStop, isAnchor: boolean, decisions: DayDecisions): StopMode {
  const mode = decisions.modeByStopId.get(stop.stopId) ?? 'normal';
  return stop.kind === 'activity' && !isAnchor ? mode : 'normal';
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

/**
 * Leaving a stop out joins the legs around it. Without a real route, the new
 * leg is taken to be as long as the longer of the two: never optimistic.
 */
function skipStop(day: RunningDay, stop: PlannedStop, decisions: DayDecisions): void {
  day.skippedStopIds.push(stop.stopId);
  day.carriedDelay += decisions.delayByStopId.get(stop.stopId) ?? 0;
  const previous = day.placed.at(-1);
  if (previous !== undefined) {
    const longerLeg =
      stop.transferToNext.minutes > previous.transferToNext.minutes
        ? stop.transferToNext
        : previous.transferToNext;
    previous.transferToNext = { ...longerLeg, isEstimated: true };
  }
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
  const isAnchor = isAnchorStop(stop, input);
  const mode = getStopMode(stop, isAnchor, decisions);
  if (mode === 'skipped') {
    skipStop(day, stop, decisions);
    return;
  }
  const start = startStop(day, stop, input);
  const duration = getEffectiveDuration(stop, mode, decisions);
  day.placed.push({
    stop,
    start,
    end: start + duration + (decisions.delayByStopId.get(stop.stopId) ?? 0),
    mode,
    isAnchor,
    shiftMinutes: start - stop.plannedStart,
    transferToNext: { ...stop.transferToNext, isEstimated: false },
  });
  day.carriedDelay = 0;
}

function fitsOpeningHours(
  intervals: readonly OpeningInterval[] | undefined,
  visit: { readonly start: number; readonly end: number },
): boolean {
  return (
    intervals === undefined ||
    intervals.some(
      (interval) => visit.start >= interval.startMinutes && visit.end <= interval.endMinutes,
    )
  );
}

/** Only what the replanning changed is checked: the plan's own times were already accepted. */
function hasChanged(scheduled: ScheduledStop): boolean {
  return (
    !scheduled.isAnchor &&
    scheduled.mode === 'normal' &&
    (scheduled.shiftMinutes !== 0 ||
      scheduled.end - scheduled.start !== scheduled.stop.durationMinutes)
  );
}

function checkOpeningHours(scheduledStops: readonly ScheduledStop[]) {
  const openingHourWarningStopIds: string[] = [];
  const mealWarnings: MealAvailabilityWarning[] = [];
  for (const scheduled of scheduledStops.filter(hasChanged)) {
    if (fitsOpeningHours(scheduled.stop.openingIntervals, scheduled)) {
      continue;
    }
    if (scheduled.stop.kind === 'meal') {
      const openAlternativeIds = scheduled.stop.mealAlternatives
        .filter((alternative) => fitsOpeningHours(alternative.openingIntervals, scheduled))
        .map((alternative) => alternative.restaurantId);
      mealWarnings.push({ stopId: scheduled.stop.stopId, openAlternativeIds });
    } else if (scheduled.stop.kind === 'activity') {
      openingHourWarningStopIds.push(scheduled.stop.stopId);
    }
  }
  return { openingHourWarningStopIds, mealWarnings };
}

/**
 * The day as it will really go, from the plan and the travellers' adjustments.
 * Fixed times (bookings, arrival) never move and the departure never goes
 * past its latest start; flexible stops follow the previous one and its
 * transfer, never earlier than planned; skipped stops leave the day. Nothing is shortened to fit: when a fixed time cannot
 * be reached, the missing minutes are reported as a deficit for the
 * travellers to resolve (`listRecoverableStops`).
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
    carriedDelay: 0,
  };
  for (const stop of input.stops) {
    placeStop({ day, stop, input, decisions });
  }
  return {
    scheduledStops: day.placed,
    skippedStopIds: day.skippedStopIds,
    freeGaps: day.freeGaps,
    margins: day.margins,
    deficits: day.deficits,
    ...checkOpeningHours(day.placed),
  };
}
