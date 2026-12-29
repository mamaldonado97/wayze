import {
  formatDayOpeningHours,
  formatOpeningHoursOnDate,
  getLocalDateTimeInZone,
  isOpenAt,
  type IsoDate,
  type OpeningHoursByDate,
  type OpeningHoursLabels,
} from '../../../domain/schedule';
import { es, formatShortDate } from '../../../shared/i18n';

const OPENING_HOURS_LABELS: OpeningHoursLabels = es.place.openingHoursLabels;

export function formatHoursOnDate(
  openingHours: OpeningHoursByDate | undefined,
  date: IsoDate,
): string {
  return formatOpeningHoursOnDate({ openingHours, date, labels: OPENING_HOURS_LABELS });
}

interface OpeningStatusParams {
  readonly openingHours: OpeningHoursByDate | undefined;
  readonly visitDate: IsoDate;
  readonly now: Date;
  readonly timeZone: string;
}

/**
 * The opening line of a place: "Abierto hoy 09:00–18:00" while travelling,
 * or the hours of the day it is visited otherwise.
 */
export function describeOpeningStatus(params: OpeningStatusParams): string {
  const localNow = getLocalDateTimeInZone(params.now, params.timeZone);
  const hoursToday = params.openingHours?.find((entry) => entry.date === localNow.date)?.hours;
  if (params.openingHours === undefined || hoursToday === undefined) {
    return es.place.hoursOnDate(
      formatShortDate(params.visitDate),
      formatHoursOnDate(params.openingHours, params.visitDate),
    );
  }
  if (hoursToday.kind === 'closed') {
    return es.place.closedToday;
  }
  if (hoursToday.kind === 'openAllDay') {
    return es.place.openAllDayToday;
  }
  const hoursText = formatDayOpeningHours(hoursToday, OPENING_HOURS_LABELS);
  return isOpenAt(params.openingHours, localNow)
    ? es.place.openToday(hoursText)
    : es.place.closedNow(hoursText);
}
