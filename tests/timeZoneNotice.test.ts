import { describe, expect, it } from 'vitest';
import { getTimeZoneDifferenceMinutes } from '../src/domain/schedule';
import { buildTimeZoneNotice } from '../src/features/itinerary/model/timeZoneNotice';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const trip = loadLisbonTrip();
const december = new Date('2026-12-10T12:00:00Z');

function noticeFrom(deviceTimeZone: string, now = december) {
  return buildTimeZoneNotice({ trip, now, deviceTimeZone });
}

describe('buildTimeZoneNotice', () => {
  it('tells a traveller still in Madrid that Lisbon is an hour behind', () => {
    expect(noticeFrom('Europe/Madrid')).toBe('Horas de Lisboa · 1 h menos que aquí');
  });

  it('says nothing once the device keeps the destination clock', () => {
    expect(noticeFrom('Europe/Lisbon')).toBeUndefined();
    // Another zone with the same time that day is the same clock.
    expect(noticeFrom('Europe/London')).toBeUndefined();
  });

  it('counts hours ahead and minutes of odd offsets', () => {
    expect(noticeFrom('America/New_York')).toBe('Horas de Lisboa · 5 h más que aquí');
    expect(noticeFrom('Asia/Kathmandu')).toBe('Horas de Lisboa · 5 h 45 min menos que aquí');
  });

  it('follows daylight saving time on each side', () => {
    // New York moves its clocks three weeks before Europe does.
    const midMarch = new Date('2026-03-15T12:00:00Z');
    expect(noticeFrom('America/New_York', midMarch)).toBe('Horas de Lisboa · 4 h más que aquí');
  });
});

describe('getTimeZoneDifferenceMinutes', () => {
  it('is negative when the zone is behind the reference', () => {
    expect(
      getTimeZoneDifferenceMinutes({
        instant: december,
        timeZone: 'Europe/Lisbon',
        referenceTimeZone: 'Europe/Madrid',
      }),
    ).toBe(-60);
  });
});
