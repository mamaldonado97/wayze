import { MEAL_CLOSING_MARGIN_MINUTES } from '../schedule';
import { MIN_MEAL_MINUTES, summarizeDayAdjustments } from './dayAdjustments';
import { rescheduleDay, type DayScheduleInput, type PlannedStop } from './rescheduleDay';

/** How long a meal lasts once the travellers' choice to shorten it is applied. */
function getMealMinutes(stop: PlannedStop, shortenedMinutes: number | undefined): number {
  return shortenedMinutes === undefined
    ? stop.durationMinutes
    : Math.min(stop.durationMinutes, Math.max(MIN_MEAL_MINUTES, shortenedMinutes));
}

/**
 * The latest a meal can start and still end by its restaurant's closing time
 * (and the margin for diners already seated), within the opening interval the plan put it in. `undefined` when the hours
 * are unknown or the plan itself did not fit them (the plan was accepted as it is).
 */
function findMealLatestStart(stop: PlannedStop, mealMinutes: number): number | undefined {
  const interval = stop.openingIntervals?.find(
    (candidate) =>
      candidate.startMinutes <= stop.plannedStart && stop.plannedStart < candidate.endMinutes,
  );
  if (interval === undefined) {
    return undefined;
  }
  const latestStart = Math.min(
    interval.endMinutes,
    interval.endMinutes + MEAL_CLOSING_MARGIN_MINUTES - mealMinutes,
  );
  return latestStart >= stop.plannedStart ? latestStart : undefined;
}

/**
 * The day with each meal that the changes push past its restaurant's closing
 * time capped there: the meal becomes a time to reach, like the departure, so
 * the delay is a deficit to recover in «Ajustar itinerario». Only those meals:
 * a limit splits the day for recovery, and meals that still fit must not.
 * Used to judge a delay, not to show the day.
 */
export function withMealClosingLimits(input: DayScheduleInput): DayScheduleInput {
  const closedMealIds = new Set(rescheduleDay(input).mealWarnings.map((warning) => warning.stopId));
  const { mealMinutesByStopId } = summarizeDayAdjustments(input.adjustments);
  const latestStartByStopId = new Map(input.latestStartByStopId);
  for (const stop of input.stops) {
    const isMovable = !input.fixedStartByStopId.has(stop.stopId);
    const latestStart =
      isMovable && closedMealIds.has(stop.stopId)
        ? findMealLatestStart(stop, getMealMinutes(stop, mealMinutesByStopId.get(stop.stopId)))
        : undefined;
    if (latestStart !== undefined) {
      latestStartByStopId.set(stop.stopId, latestStart);
    }
  }
  return { ...input, latestStartByStopId };
}

/** Whether `stopId` is a meal capped by {@link withMealClosingLimits} rather than a fixed time. */
export function isMealClosingLimit(input: DayScheduleInput, stopId: string): boolean {
  const stop = input.stops.find((candidate) => candidate.stopId === stopId);
  return (
    stop?.kind === 'meal' &&
    !input.fixedStartByStopId.has(stopId) &&
    input.latestStartByStopId.has(stopId)
  );
}
