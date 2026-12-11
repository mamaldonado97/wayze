import { addDaysToIsoDate, type IsoDate } from './isoDate';
import { MINUTES_PER_DAY, type LocalDateTime } from './timeOfDay';

/**
 * A meal may run a little past closing time: diners already seated finish,
 * and a few minutes either way is noise in the AI's estimates.
 */
export const MEAL_CLOSING_MARGIN_MINUTES = 15;

/**
 * An opening interval on one date. `endMinutes` is always greater than
 * `startMinutes`; it exceeds 1440 when the interval crosses midnight (19:00-02:00 → 1140-1560).
 */
export interface OpeningInterval {
  readonly startMinutes: number;
  readonly endMinutes: number;
}

export type DayOpeningHours =
  | { readonly kind: 'closed' }
  | { readonly kind: 'openAllDay' }
  | { readonly kind: 'intervals'; readonly intervals: readonly OpeningInterval[] };

export interface DatedOpeningHours {
  readonly date: IsoDate;
  readonly hours: DayOpeningHours;
}

/** Opening hours for each date of the trip, as listed in `horario_dias_viaje`. */
export type OpeningHoursByDate = readonly DatedOpeningHours[];

/** A stretch of time on a date; `endMinutes` may exceed 1440 when it runs past midnight. */
export interface VisitInterval {
  readonly date: IsoDate;
  readonly startMinutes: number;
  readonly endMinutes: number;
}

export type VisitOpeningStatus = 'open' | 'closedAllDay' | 'outsideOpeningHours' | 'unknownDate';

function findHoursForDate(
  openingHours: OpeningHoursByDate,
  date: IsoDate,
): DayOpeningHours | undefined {
  return openingHours.find((datedHours) => datedHours.date === date)?.hours;
}

function getIntervals(hours: DayOpeningHours | undefined): readonly OpeningInterval[] {
  return hours?.kind === 'intervals' ? hours.intervals : [];
}

function containsSpan(interval: OpeningInterval, startMinutes: number, endMinutes: number) {
  return startMinutes >= interval.startMinutes && endMinutes <= interval.endMinutes;
}

/**
 * Whether the place is open at a given moment, including intervals of the
 * previous date that cross midnight (a bar open 19:00-02:00 is open at 01:00 the next day).
 */
export function isOpenAt(openingHours: OpeningHoursByDate, dateTime: LocalDateTime): boolean {
  const hoursToday = findHoursForDate(openingHours, dateTime.date);
  if (hoursToday?.kind === 'openAllDay') {
    return true;
  }
  const minute = dateTime.minutesOfDay;
  const isOpenFromToday = getIntervals(hoursToday).some((interval) =>
    containsSpan(interval, minute, minute),
  );
  const hoursYesterday = findHoursForDate(openingHours, addDaysToIsoDate(dateTime.date, -1));
  const minuteFromYesterday = minute + MINUTES_PER_DAY;
  const isOpenFromYesterday = getIntervals(hoursYesterday).some((interval) =>
    containsSpan(interval, minuteFromYesterday, minuteFromYesterday),
  );
  return isOpenFromToday || isOpenFromYesterday;
}

/**
 * Checks that a whole visit fits inside one opening interval of its date.
 * A visit that ends exactly at closing time still fits.
 */
export function getVisitOpeningStatus(
  openingHours: OpeningHoursByDate,
  visit: VisitInterval,
): VisitOpeningStatus {
  const hours = findHoursForDate(openingHours, visit.date);
  if (hours === undefined) {
    return 'unknownDate';
  }
  if (hours.kind === 'openAllDay') {
    return 'open';
  }
  if (hours.kind === 'closed') {
    return 'closedAllDay';
  }
  const fitsInAnInterval = hours.intervals.some((interval) =>
    containsSpan(interval, visit.startMinutes, visit.endMinutes),
  );
  return fitsInAnInterval ? 'open' : 'outsideOpeningHours';
}
