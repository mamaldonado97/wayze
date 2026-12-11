/** How a stop is done: as planned, seen on the way without stopping, or left out of the day. */
export type StopMode = 'normal' | 'passingBy' | 'skipped';

/**
 * One change the travellers made to a day. A day keeps them as a list, in the
 * order they were made, so the last one can be undone and all of them dropped.
 */
export type DayAdjustment =
  /** Running `minutes` late at `stopId`: everything after it starts later. */
  | { readonly kind: 'delay'; readonly stopId: string; readonly minutes: number }
  /** A later change to the same stop wins; `normal` brings a skipped stop back. */
  | { readonly kind: 'stopMode'; readonly stopId: string; readonly mode: StopMode }
  /**
   * Giving up a stop booked at a time (`fixedStart`, in minutes of the day).
   * Booking it at another time brings it back, and so does `normal`.
   */
  | { readonly kind: 'giveUpBooking'; readonly stopId: string; readonly fixedStart: number }
  /** A shorter meal (never below {@link MIN_MEAL_MINUTES}). */
  | { readonly kind: 'mealDuration'; readonly stopId: string; readonly minutes: number };

/** The shortest a meal can be made to recover time. */
export const MIN_MEAL_MINUTES = 45;

/** What a day's adjustments add up to, stop by stop. */
export interface DayDecisions {
  readonly modeByStopId: ReadonlyMap<string, StopMode>;
  /** Minutes of delay after each stop, added up. */
  readonly delayByStopId: ReadonlyMap<string, number>;
  readonly mealMinutesByStopId: ReadonlyMap<string, number>;
  /** The booked time given up at each stop. */
  readonly givenUpStartByStopId: ReadonlyMap<string, number>;
}

/** Folds a day's adjustments, in order, into the decision for each stop. */
export function summarizeDayAdjustments(adjustments: readonly DayAdjustment[]): DayDecisions {
  const modeByStopId = new Map<string, StopMode>();
  const delayByStopId = new Map<string, number>();
  const mealMinutesByStopId = new Map<string, number>();
  const givenUpStartByStopId = new Map<string, number>();
  for (const adjustment of adjustments) {
    switch (adjustment.kind) {
      case 'delay':
        delayByStopId.set(
          adjustment.stopId,
          (delayByStopId.get(adjustment.stopId) ?? 0) + adjustment.minutes,
        );
        break;
      case 'stopMode':
        modeByStopId.set(adjustment.stopId, adjustment.mode);
        if (adjustment.mode === 'normal') {
          givenUpStartByStopId.delete(adjustment.stopId);
        }
        break;
      case 'giveUpBooking':
        givenUpStartByStopId.set(adjustment.stopId, adjustment.fixedStart);
        break;
      case 'mealDuration':
        mealMinutesByStopId.set(adjustment.stopId, adjustment.minutes);
        break;
    }
  }
  return { modeByStopId, delayByStopId, mealMinutesByStopId, givenUpStartByStopId };
}
