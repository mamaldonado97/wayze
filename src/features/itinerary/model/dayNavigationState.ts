/**
 * What a screen that adjusted the day (`Ajustar itinerario`) hands to the Day
 * screen when it goes back to it: the change just saved, for its toast.
 */
export interface DayNavigationState {
  readonly adjustedChangeId: string;
}

export function buildDayNavigationState(changeId: string): DayNavigationState {
  return { adjustedChangeId: changeId };
}

/** The change to offer undoing, if the Day screen was opened right after one. */
export function readAdjustedChangeId(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('adjustedChangeId' in state)) {
    return undefined;
  }
  const { adjustedChangeId } = state;
  return typeof adjustedChangeId === 'string' ? adjustedChangeId : undefined;
}
