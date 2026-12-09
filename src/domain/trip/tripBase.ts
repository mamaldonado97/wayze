import type { TravelMode } from './trip';

/**
 * Where each day starts and ends: the accommodation; on a day trip by car,
 * the starting point the traveller gave or, without one, a car park the AI
 * chooses; on a day trip by plane, nowhere but the airports.
 */
export type TripBase = 'accommodation' | 'startingPoint' | 'parking' | 'none';

/** What decides the base: both the trip request and the trip overview have it. */
export interface TripBaseSource {
  readonly accommodationAddress: string | undefined;
  readonly startingPointAddress: string | undefined;
  readonly travel: { readonly mode: TravelMode };
}

/** Which base the trip has; the `ALOJAMIENTO` anchor points at it. */
export function getTripBase(source: TripBaseSource): TripBase {
  if (source.accommodationAddress !== undefined) {
    return 'accommodation';
  }
  if (source.travel.mode === 'flight') {
    return 'none';
  }
  return source.startingPointAddress === undefined ? 'parking' : 'startingPoint';
}

/** The address of the base, when the traveller gave one. */
export function getTripBaseAddress(source: TripBaseSource): string | undefined {
  switch (getTripBase(source)) {
    case 'accommodation':
      return source.accommodationAddress;
    case 'startingPoint':
      return source.startingPointAddress;
    case 'parking':
    case 'none':
      return undefined;
  }
}
