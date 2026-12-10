import { getTimeZoneDifferenceMinutes } from '../../../domain/schedule';
import type { Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';

interface TimeZoneNoticeParams {
  readonly trip: Trip;
  readonly now: Date;
  readonly deviceTimeZone: string;
}

/**
 * «Horas de Lisboa · 1 h menos que aquí» while the device keeps another clock
 * (before leaving, typically): the plan's times are always the destination's.
 * `undefined` when both clocks agree.
 */
export function buildTimeZoneNotice(params: TimeZoneNoticeParams): string | undefined {
  const differenceMinutes = getTimeZoneDifferenceMinutes({
    instant: params.now,
    timeZone: params.trip.overview.timeZone,
    referenceTimeZone: params.deviceTimeZone,
  });
  if (differenceMinutes === 0) {
    return undefined;
  }
  const difference = formatDuration(Math.abs(differenceMinutes));
  return es.timeZone.notice({
    destination: params.trip.overview.destination,
    difference,
    isAhead: differenceMinutes > 0,
  });
}
