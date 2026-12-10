import { findStopById, type Trip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';

/**
 * How a stop with a fixed time or a latest start is named inside a sentence
 * («No llegáis a la salida al aeropuerto»): the arrival and the departure by
 * what they are, a booked stop by its title.
 */
export function describeAnchor(trip: Trip, stopId: string): string {
  const stop = findStopById(trip, stopId);
  const { anchors } = es.replanning;
  switch (stop?.kind) {
    case 'departure':
      return trip.overview.travel.mode === 'flight'
        ? anchors.departureByPlane
        : anchors.departureByCar;
    case 'arrival':
      return anchors.arrival;
    default:
      return stop?.title ?? stopId;
  }
}
