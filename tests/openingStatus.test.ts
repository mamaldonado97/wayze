import { expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { describeOpeningStatus } from '../src/features/itinerary/model/openingHoursText';

const visitDate = '2026-12-12' as IsoDate;

it('says once that a place is open all day', () => {
  expect(
    describeOpeningStatus({
      openingHours: [{ date: visitDate, hours: { kind: 'openAllDay' } }],
      visitDate,
      now: new Date('2026-12-12T11:00:00Z'),
      timeZone: 'Europe/Lisbon',
    }),
  ).toBe('Abierto hoy, 24 h');
});
