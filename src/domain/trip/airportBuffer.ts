import type { LuggageKind, TripTravel } from './trip';

export const AIRPORT_BUFFER_MINUTES = 120;
export const AIRPORT_BUFFER_MINUTES_PASSPORT_CONTROL = 180;

// The rule until v3.9: trips planned with it are still measured by it, or they would stop
// being valid and could not be opened.
const FORMER_BUFFER_MINUTES_BY_LUGGAGE: Readonly<Record<LuggageKind, number>> = {
  carryOnOnly: 90,
  checkedBag: 120,
};

/**
 * How long before the flight back travellers must be at the airport: longer
 * with passport control. `hasPassportControl` is `undefined` in trips planned
 * before the form asked for it, which keep the rule they were planned with.
 */
export function getRequiredAirportBufferMinutes(params: {
  readonly luggage: LuggageKind;
  readonly hasPassportControl: boolean | undefined;
}): number {
  if (params.hasPassportControl === undefined) {
    return FORMER_BUFFER_MINUTES_BY_LUGGAGE[params.luggage];
  }
  return params.hasPassportControl
    ? AIRPORT_BUFFER_MINUTES_PASSPORT_CONTROL
    : AIRPORT_BUFFER_MINUTES;
}

/**
 * How long before leaving the `salida` stop must start: the airport buffer by
 * plane; by car one leaves straight from the accommodation.
 */
export function getDepartureBufferMinutes(travel: TripTravel): number {
  return travel.mode === 'flight' ? travel.airportBufferMinutes : 0;
}
