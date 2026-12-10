import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import type { IsoDate } from './isoDate';
import { MINUTES_PER_HOUR, type LocalDateTime } from './timeOfDay';

/** The wall-clock date and time at `instant` in an IANA time zone (the trip's `zona_horaria`). */
export function getLocalDateTimeInZone(instant: Date, timeZone: string): LocalDateTime {
  const zonedDate = new TZDate(instant.getTime(), timeZone);
  return {
    date: format(zonedDate, 'yyyy-MM-dd') as IsoDate,
    minutesOfDay: zonedDate.getHours() * MINUTES_PER_HOUR + zonedDate.getMinutes(),
  };
}

/**
 * How many minutes `timeZone`'s clock is ahead of `referenceTimeZone`'s at `instant`:
 * Lisbon against Madrid is -60. Daylight saving time is taken into account.
 */
export function getTimeZoneDifferenceMinutes(params: {
  readonly instant: Date;
  readonly timeZone: string;
  readonly referenceTimeZone: string;
}): number {
  return (
    getUtcOffsetMinutes(params.instant, params.timeZone) -
    getUtcOffsetMinutes(params.instant, params.referenceTimeZone)
  );
}

function getUtcOffsetMinutes(instant: Date, timeZone: string): number {
  return -new TZDate(instant.getTime(), timeZone).getTimezoneOffset();
}
