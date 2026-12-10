import { useOutletContext } from 'react-router';
import type { StoredTrip, Trip } from '../../../domain/trip';

/**
 * The trip a screen shows: `trip` is the day as it will really go (bookings
 * with a time and day changes applied, skipped stops left out, ADR 0016);
 * `plannedTrip` is the plan as imported, for what is measured against it.
 */
export interface CurrentTrip extends StoredTrip {
  readonly plannedTrip: Trip;
}

/** What {@link TripLayout} hands to the screens nested inside it. */
export interface TripOutletContext {
  readonly currentTrip: CurrentTrip;
}

/** The trip of the current `/viaje/:tripId/…` route, already loaded by the layout. */
export function useCurrentTrip(): CurrentTrip {
  return useOutletContext<TripOutletContext>().currentTrip;
}
