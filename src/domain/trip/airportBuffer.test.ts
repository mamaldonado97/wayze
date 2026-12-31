import { describe, expect, it } from 'vitest';
import { getRequiredAirportBufferMinutes } from './airportBuffer';

describe('getRequiredAirportBufferMinutes', () => {
  it.each(['carryOnOnly', 'checkedBag'] as const)(
    'asks for two hours, or three with passport control, whatever the luggage (%s)',
    (luggage) => {
      expect(getRequiredAirportBufferMinutes({ luggage, hasPassportControl: false })).toBe(120);
      expect(getRequiredAirportBufferMinutes({ luggage, hasPassportControl: true })).toBe(180);
    },
  );

  it('keeps the former rule in trips planned before passport control was asked for', () => {
    const hasPassportControl = undefined;
    expect(getRequiredAirportBufferMinutes({ luggage: 'carryOnOnly', hasPassportControl })).toBe(
      90,
    );
    expect(getRequiredAirportBufferMinutes({ luggage: 'checkedBag', hasPassportControl })).toBe(
      120,
    );
  });
});
