import { estimateWalkingMinutes } from '../routing';
import type { TicketRecommendation, TransferMode } from '../trip';
import type { DayAdjustment, StopMode } from './dayAdjustments';
import {
  PASSING_BY_MINUTES,
  rescheduleDay,
  type DayScheduleInput,
  type DayScheduleResult,
  type ScheduleDeficit,
  type ScheduledStop,
} from './rescheduleDay';
import { joinLegs } from './joinLegs';

/** A stop is on the way when going past it adds at most this much walking. */
export const MAX_PASSING_BY_DETOUR_MINUTES = 5;

/**
 * Why a stop cannot be seen on the way: going past it is a detour, it is
 * reached by transport, or where it or its neighbours are is unknown.
 */
export type PassingByUnavailableReason = 'offRoute' | 'notOnFoot' | 'unknownPosition';

/** A flexible visit the travellers may see on the way or leave out to recover time. */
export interface RecoverableStop {
  readonly stopId: string;
  readonly currentMode: Exclude<StopMode, 'skipped'>;
  /** How long the visit lasts as planned. */
  readonly visitMinutes: number;
  /** Minutes each choice saves against visiting it; `passingBy` is `null` when it is not possible. */
  readonly minutesSavedByMode: { readonly passingBy: number | null; readonly skipped: number };
  readonly passingByUnavailableReason: PassingByUnavailableReason | undefined;
  /** Extra walking to go past it instead of straight on, when it can be worked out. */
  readonly passingByDetourMinutes: number | undefined;
  readonly recommendation: TicketRecommendation | undefined;
  readonly isMustSee: boolean;
}

function isOnFoot(mode: TransferMode): boolean {
  return mode === 'walk' || mode === 'none';
}

function estimateDetourMinutes(
  previous: ScheduledStop,
  scheduled: ScheduledStop,
  next: ScheduledStop,
): number | undefined {
  const [from, via, to] = [previous, scheduled, next].map((entry) => entry.stop.coordinates);
  if (from === undefined || via === undefined || to === undefined) {
    return undefined;
  }
  return Math.max(
    0,
    estimateWalkingMinutes(from, via) +
      estimateWalkingMinutes(via, to) -
      estimateWalkingMinutes(from, to),
  );
}

function describePassingBy(
  previous: ScheduledStop | undefined,
  scheduled: ScheduledStop,
  next: ScheduledStop | undefined,
): { reason: PassingByUnavailableReason | undefined; detourMinutes: number | undefined } {
  if (previous === undefined || next === undefined) {
    return { reason: 'unknownPosition', detourMinutes: undefined };
  }
  const detourMinutes = estimateDetourMinutes(previous, scheduled, next);
  if (!isOnFoot(previous.transferToNext.mode) || !isOnFoot(scheduled.transferToNext.mode)) {
    return { reason: 'notOnFoot', detourMinutes };
  }
  if (detourMinutes === undefined) {
    return { reason: 'unknownPosition', detourMinutes };
  }
  return {
    reason: detourMinutes > MAX_PASSING_BY_DETOUR_MINUTES ? 'offRoute' : undefined,
    detourMinutes,
  };
}

/** Travel time saved by going straight from the stop before to the one after. */
function estimateTravelSaved(
  previous: ScheduledStop | undefined,
  scheduled: ScheduledStop,
  next: ScheduledStop | undefined,
): number {
  if (previous === undefined) {
    return 0;
  }
  const joinedLeg = joinLegs(
    [previous.transferToNext, scheduled.transferToNext],
    [previous, scheduled, next].map((entry) => entry?.stop.coordinates),
  );
  return previous.transferToNext.minutes + scheduled.transferToNext.minutes - joinedLeg.minutes;
}

function describeRecoverableStop(
  scheduledStops: readonly ScheduledStop[],
  index: number,
): RecoverableStop | undefined {
  const scheduled = scheduledStops[index];
  if (scheduled === undefined) {
    return undefined;
  }
  const previous = scheduledStops[index - 1];
  const { stop } = scheduled;
  const next = scheduledStops[index + 1];
  const passingBy = describePassingBy(previous, scheduled, next);
  return {
    stopId: stop.stopId,
    currentMode: scheduled.mode,
    visitMinutes: stop.durationMinutes,
    minutesSavedByMode: {
      passingBy:
        passingBy.reason === undefined
          ? Math.max(0, stop.durationMinutes - PASSING_BY_MINUTES)
          : null,
      skipped: stop.durationMinutes + estimateTravelSaved(previous, scheduled, next),
    },
    passingByUnavailableReason: passingBy.reason,
    passingByDetourMinutes: passingBy.detourMinutes,
    recommendation: stop.recommendation,
    isMustSee: stop.isMustSee,
  };
}

/**
 * The stops that can give time back before a fixed time: the flexible visits
 * of the deficit's stretch after `fromStopId` (the stop under way, which is
 * not offered). Fixed times, booked stops, meals and transfers are never listed.
 */
export function listRecoverableStops(params: {
  readonly schedule: DayScheduleResult;
  readonly deficit: ScheduleDeficit;
  readonly fromStopId?: string | undefined;
}): RecoverableStop[] {
  const { schedule, deficit, fromStopId } = params;
  const fromIndex = fromStopId === undefined ? -1 : deficit.segmentStopIds.indexOf(fromStopId);
  const candidateIds = new Set(deficit.segmentStopIds.slice(fromIndex + 1));
  return schedule.scheduledStops.flatMap((scheduled, index) => {
    const { stop } = scheduled;
    const isCandidate =
      candidateIds.has(stop.stopId) && stop.kind === 'activity' && !stop.hasBooking;
    const recoverable = isCandidate
      ? describeRecoverableStop(schedule.scheduledStops, index)
      : undefined;
    return recoverable === undefined ? [] : [recoverable];
  });
}

/** The day's input with the chosen modes added as the latest adjustments. */
export function applyRecoveryChoice(
  input: DayScheduleInput,
  chosenModes: ReadonlyMap<string, StopMode>,
): DayScheduleInput {
  const choices: DayAdjustment[] = [...chosenModes].map(([stopId, mode]) => ({
    kind: 'stopMode',
    stopId,
    mode,
  }));
  return { ...input, adjustments: [...input.adjustments, ...choices] };
}

export interface RecoveryEvaluation {
  /** Of the deficit's minutes, how many the choice gives back. */
  readonly minutesRecovered: number;
  /** Minutes still missing: they would arrive this late. */
  readonly remainingDeficit: number;
  /**
   * Minutes to spare before the fixed time when nothing is missing;
   * `undefined` when it is no longer a time to reach (a shorter meal that now
   * fits its restaurant's hours, or a stop left out).
   */
  readonly marginAfter: number | undefined;
}

/**
 * What a choice of modes achieves against a deficit, by rescheduling the day
 * with it: stops never start earlier than planned, so a saving can end up as
 * free time before a later stop instead of margin at the fixed time.
 */
export function evaluateRecoveryChoice(params: {
  readonly input: DayScheduleInput;
  readonly deficit: ScheduleDeficit;
  readonly chosenModes: ReadonlyMap<string, StopMode>;
}): RecoveryEvaluation {
  const { input, deficit, chosenModes } = params;
  const schedule = rescheduleDay(applyRecoveryChoice(input, chosenModes));
  const remainingDeficit =
    schedule.deficits.find((candidate) => candidate.anchorStopId === deficit.anchorStopId)
      ?.minutes ?? 0;
  const marginAfter =
    remainingDeficit > 0
      ? 0
      : schedule.margins.find((margin) => margin.anchorStopId === deficit.anchorStopId)?.minutes;
  return {
    minutesRecovered: Math.max(0, deficit.minutes - remainingDeficit),
    remainingDeficit,
    marginAfter,
  };
}

// Seeing a stop on the way costs far less than missing it; within each, free
// places cost less than those seen from outside, and those less than paid ones.
const MODE_LOSS: Readonly<Record<StopMode, number>> = { normal: 0, passingBy: 1, skipped: 10 };
const RECOMMENDATION_LOSS: Readonly<Record<TicketRecommendation, number>> = {
  free: 1,
  exteriorOnly: 2,
  pay: 3,
};
const UNKNOWN_RECOMMENDATION_LOSS = 2;

/** More stops than this are not combined: the suggestion keeps to the nearest ones. */
const MAX_SUGGESTION_STOPS = 7;

function listModeChoices(stop: RecoverableStop): StopMode[] {
  return stop.minutesSavedByMode.passingBy === null
    ? ['normal', 'skipped']
    : ['normal', 'passingBy', 'skipped'];
}

/** Every combination of modes for the stops (at most 3^MAX_SUGGESTION_STOPS). */
function listCombinations(stops: readonly RecoverableStop[]): Map<string, StopMode>[] {
  return stops.reduce<Map<string, StopMode>[]>(
    (combinations, stop) =>
      combinations.flatMap((combination) =>
        listModeChoices(stop).map(
          (mode) => new Map<string, StopMode>([...combination, [stop.stopId, mode]]),
        ),
      ),
    [new Map<string, StopMode>()],
  );
}

interface ChoiceCost {
  readonly loss: number;
  /** Minutes of visit the travellers give up: the tie-breaker between equal losses. */
  readonly minutesLost: number;
}

function calculateCost(
  stops: readonly RecoverableStop[],
  combination: ReadonlyMap<string, StopMode>,
): ChoiceCost {
  return stops.reduce(
    (cost, stop) => {
      const mode = combination.get(stop.stopId) ?? 'normal';
      const recommendationLoss =
        stop.recommendation === undefined
          ? UNKNOWN_RECOMMENDATION_LOSS
          : RECOMMENDATION_LOSS[stop.recommendation];
      const minutesLost =
        mode === 'skipped'
          ? stop.visitMinutes
          : mode === 'passingBy'
            ? Math.max(0, stop.visitMinutes - PASSING_BY_MINUTES)
            : 0;
      return {
        loss: cost.loss + MODE_LOSS[mode] * recommendationLoss,
        minutesLost: cost.minutesLost + minutesLost,
      };
    },
    { loss: 0, minutesLost: 0 },
  );
}

function isCheaper(cost: ChoiceCost, best: ChoiceCost | undefined): boolean {
  return (
    best === undefined ||
    cost.loss < best.loss ||
    (cost.loss === best.loss && cost.minutesLost < best.minutesLost)
  );
}

/**
 * The least costly choice that covers the deficit, to fill in the controls
 * with one tap (it applies nothing). Seeing on the way comes before leaving
 * out, and free places before those seen from outside and paid ones;
 * must-see places are never suggested. Between equal losses, the one that
 * gives up fewer minutes of visit wins, so a short stop goes before a long
 * one. Trying every combination is fine: a stretch has a handful of visits.
 * The choice names a mode for every candidate stop; `null` when nothing
 * covers the deficit.
 */
export function suggestRecoveryChoice(params: {
  readonly input: DayScheduleInput;
  readonly deficit: ScheduleDeficit;
  readonly recoverableStops: readonly RecoverableStop[];
}): Map<string, StopMode> | null {
  const { input, deficit } = params;
  const candidates = params.recoverableStops
    .filter((stop) => !stop.isMustSee)
    .slice(0, MAX_SUGGESTION_STOPS);
  let best: { combination: Map<string, StopMode>; cost: ChoiceCost } | undefined;
  for (const combination of listCombinations(candidates)) {
    const cost = calculateCost(candidates, combination);
    if (cost.loss === 0 || !isCheaper(cost, best?.cost)) {
      continue;
    }
    const evaluation = evaluateRecoveryChoice({ input, deficit, chosenModes: combination });
    if (evaluation.remainingDeficit === 0) {
      best = { combination, cost };
    }
  }
  return best === undefined ? null : best.combination;
}
