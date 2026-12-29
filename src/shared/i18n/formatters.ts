import { es } from './es';

const LOCALE = 'es-ES';
const MINUTES_PER_HOUR = 60;
const METERS_PER_KILOMETER = 1000;

// IsoDate strings are calendar dates; formatting them at UTC midnight in UTC never shifts the day.
const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const longDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/** "sáb, 12 dic" */
export function formatShortDate(isoDate: string): string {
  return shortDateFormatter.format(toUtcDate(isoDate));
}

/** "sábado, 12 de diciembre" */
export function formatLongDate(isoDate: string): string {
  return longDateFormatter.format(toUtcDate(isoDate));
}

/** "11–13 dic" style range, written out with both short dates for clarity. */
export function formatDateRange(startDate: string, endDate: string): string {
  return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
}

const dayAndMonthFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dayMonthAndYearFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "14–18 ene", "30 dic – 2 ene"; with the year, "2–5 oct 2026". A single day has no range. */
export function formatCompactDateRange(
  startDate: string,
  endDate: string,
  options: { readonly hasYear: boolean },
): string {
  const formatter = options.hasYear ? dayMonthAndYearFormatter : dayAndMonthFormatter;
  return formatter.formatRange(toUtcDate(startDate), toUtcDate(endDate));
}

/** The two parts of a calendar page: "14" and "ene". */
export function formatDayAndMonth(isoDate: string): {
  readonly day: string;
  readonly month: string;
} {
  const parts = dayAndMonthFormatter.formatToParts(toUtcDate(isoDate));
  const findPart = (type: 'day' | 'month') => parts.find((part) => part.type === type)?.value ?? '';
  return { day: findPart('day'), month: findPart('month') };
}

/** A device timestamp such as `savedAt`, in the device's own time zone. */
export function formatTimestamp(isoTimestamp: string): string {
  return dateTimeFormatter.format(new Date(isoTimestamp));
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export function formatMoneyRange(minimum: number, maximum: number, currency: string): string {
  return es.common.priceRange(formatMoney(minimum, currency), formatMoney(maximum, currency));
}

/** "45 min", "1 h 30 min" */
export function formatDuration(totalMinutes: number): string {
  if (totalMinutes < MINUTES_PER_HOUR) {
    return es.common.minutes(totalMinutes);
  }
  return es.common.hoursAndMinutes(
    Math.floor(totalMinutes / MINUTES_PER_HOUR),
    totalMinutes % MINUTES_PER_HOUR,
  );
}

/** "450 m", "1,6 km"; empty for 0 so it can be left out of a sentence. */
export function formatDistance(meters: number): string {
  if (meters === 0) {
    return '';
  }
  if (meters < METERS_PER_KILOMETER) {
    return `${String(meters)} m`;
  }
  const kilometers = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(
    meters / METERS_PER_KILOMETER,
  );
  return `${kilometers} km`;
}

const HOURS_PER_DAY = 24;

/**
 * A time of day as people write it, without a leading zero: "9:00", "22:45".
 * Minutes past midnight of the next day (an arrival at 00:35) wrap to "0:35".
 */
export function formatClockTime(minutesOfDay: number): string {
  const hours = Math.floor(minutesOfDay / MINUTES_PER_HOUR) % HOURS_PER_DAY;
  const minutes = String(minutesOfDay % MINUTES_PER_HOUR).padStart(2, '0');
  return `${String(hours)}:${minutes}`;
}

const countryNames = new Intl.DisplayNames([LOCALE], { type: 'region', fallback: 'code' });

/** "Portugal" for "PT"; the code itself if the browser does not know it. */
export function formatCountryName(countryCode: string): string {
  try {
    return countryNames.of(countryCode) ?? countryCode;
  } catch {
    return countryCode;
  }
}

/** "9:00 a 22:45": the span of a day, short enough to stay on one line. */
export function formatTimeSpan(startMinutes: number, endMinutes: number): string {
  return es.day.timeSpan(formatClockTime(startMinutes), formatClockTime(endMinutes));
}
