import { DELAY_STEP_MINUTES } from '../../../domain/replanning';

/** Below this, being behind is the plan's slack: nothing says the travellers run late. */
const BEHIND_PLAN_MINUTES = 15;

/**
 * How far behind the plan the travellers are, rounded to {@link DELAY_STEP_MINUTES},
 * when it is worth saying (see `ItineraryFocus.minutesLate`); `undefined` otherwise.
 * The card says it, and the timeline drops the line «ahora», which would read as ahead.
 */
export function getMinutesBehindPlan(minutesLate: number | undefined): number | undefined {
  if (minutesLate === undefined) {
    return undefined;
  }
  const rounded = Math.round(minutesLate / DELAY_STEP_MINUTES) * DELAY_STEP_MINUTES;
  return rounded >= BEHIND_PLAN_MINUTES ? rounded : undefined;
}
