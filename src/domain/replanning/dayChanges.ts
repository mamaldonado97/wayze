import type { DayAdjustment } from './dayAdjustments';

/**
 * One change to a day as the trip keeps it: the adjustments made with one
 * tap (a delay, or the stops chosen to recover time), undone together.
 */
export interface DayChange {
  readonly changeId: string;
  /** ISO timestamp. */
  readonly createdAt: string;
  /** Email of who made it, when the trip is in an account. */
  readonly createdBy: string | undefined;
  readonly adjustments: readonly DayAdjustment[];
}

/** The changes made to each date of a trip, oldest first. Shared by everyone on the trip. */
export type DayChangesByDate = Readonly<Record<string, readonly DayChange[]>>;

/** Adds a change to the end of a day. */
export function appendDayChange(
  changesByDate: DayChangesByDate,
  params: { readonly date: string; readonly change: DayChange },
): DayChangesByDate {
  const { date, change } = params;
  return { ...changesByDate, [date]: [...(changesByDate[date] ?? []), change] };
}

/** Takes one change out of a day; a day left without changes is dropped. */
export function removeDayChange(
  changesByDate: DayChangesByDate,
  params: { readonly date: string; readonly changeId: string },
): DayChangesByDate {
  const { date, changeId } = params;
  const remaining = (changesByDate[date] ?? []).filter((change) => change.changeId !== changeId);
  return remaining.length === 0
    ? clearDayChanges(changesByDate, date)
    : { ...changesByDate, [date]: remaining };
}

/** Back to the plan for a day: none of its changes. */
export function clearDayChanges(changesByDate: DayChangesByDate, date: string): DayChangesByDate {
  return Object.fromEntries(
    Object.entries(changesByDate).filter(([changedDate]) => changedDate !== date),
  );
}

/** Every adjustment of a day, in the order it was made. */
export function listDayAdjustments(changesByDate: DayChangesByDate, date: string): DayAdjustment[] {
  return (changesByDate[date] ?? []).flatMap((change) => change.adjustments);
}

/** The change «Deshacer» takes back: the latest one of the day. */
export function findLastDayChange(
  changesByDate: DayChangesByDate,
  date: string,
): DayChange | undefined {
  return changesByDate[date]?.at(-1);
}
