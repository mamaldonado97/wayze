import type { IsoDate } from '../schedule';

/**
 * Whether the whole trip fits in one day: a day trip has no accommodation,
 * so the day runs from the arrival to the departure.
 */
export function isDayTrip(dates: {
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
}): boolean {
  return dates.startDate === dates.endDate;
}
