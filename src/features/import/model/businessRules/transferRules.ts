import { calculateStraightLineMeters, isImpossibleLeg } from '../../../../domain/routing';
import { getStopCoordinates, type ItineraryStop, type Trip } from '../../../../domain/trip';
import { es, formatDistance } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';

function checkTransfer(trip: Trip, stop: ItineraryStop, rowNumber: number): ValidationIssue[] {
  const next = trip.itinerary[rowNumber];
  const from = getStopCoordinates(trip, stop, {});
  if (next?.date !== stop.date || from === undefined) {
    return [];
  }
  const to = getStopCoordinates(trip, next, {});
  const leg = stop.transferToNext;
  // The accommodation's position may be approximate: a walk to it proves nothing.
  const isRoughWalk =
    (leg.mode === 'walk' || leg.mode === 'none') &&
    [stop, next].some((end) => end.kind !== 'activity' && end.kind !== 'meal');
  if (to === undefined || isRoughWalk || !isImpossibleLeg(leg, from, to)) {
    return [];
  }
  const meters = Math.round(calculateStraightLineMeters(from, to));
  return [
    createIssue({
      code: 'IMPOSSIBLE_TRANSFER',
      section: 'itinerario',
      rowNumber,
      column: 'traslado_min',
      receivedValue: String(leg.minutes),
      message: es.importValidation.messages.impossibleTransfer({
        from: stop.title,
        to: next.title,
        distance: formatDistance(meters),
      }),
    }),
  ];
}

/** Each stop can be reached from the previous one: otherwise one of them is in the wrong place. */
export function validateTransfers(trip: Trip): ValidationIssue[] {
  return trip.itinerary.flatMap((stop, index) => checkTransfer(trip, stop, index + 1));
}
