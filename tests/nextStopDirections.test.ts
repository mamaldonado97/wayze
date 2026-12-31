import { describe, expect, it } from 'vitest';
import { findStopById } from '../src/domain/trip';
import { buildNextStopDirectionsUrl } from '../src/features/itinerary/model/nextStopDirections';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

const trip = loadLisbonTrip();

function directionsTo(stopId: string, now: Date, mealSelections = {}) {
  const stop = findStopById(trip, stopId);
  if (stop === undefined) {
    throw new Error('The Lisbon fixture changed');
  }
  return buildNextStopDirectionsUrl({ trip, stop, mealSelections, now });
}

describe('buildNextStopDirectionsUrl', () => {
  const sundayMorning = atLisbonTime('2026-12-13T11:30');

  it('goes to the chosen restaurant by the way the plan gets there', () => {
    // From the LX Factory to lunch the plan takes the tram.
    const url = directionsTo('3-3', sundayMorning);
    expect(url).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
    expect(url).toMatch(/&travelmode=transit$/);
    // From lunch to the monastery, on foot.
    expect(directionsTo('3-4', sundayMorning)).toMatch(/&travelmode=walking$/);
  });

  it('drives when the plan goes there by car', () => {
    const itinerary = trip.itinerary.map((stop) => ({
      ...stop,
      transferToNext: { ...stop.transferToNext, mode: 'car' as const },
    }));
    const byCar = { ...trip, itinerary };
    const stop = findStopById(byCar, '3-3');
    if (stop === undefined) {
      throw new Error('The Lisbon fixture changed');
    }
    expect(
      buildNextStopDirectionsUrl({ trip: byCar, stop, mealSelections: {}, now: sundayMorning }),
    ).toMatch(/&travelmode=driving$/);
  });

  it('lets Google Maps choose for the first stop of the day', () => {
    expect(directionsTo('3-1', atLisbonTime('2026-12-13T08:00'))).not.toContain('travelmode');
  });

  it('offers nothing for a stop of another day, as before the trip', () => {
    expect(directionsTo('3-3', new Date('2026-11-28T10:00:00Z'))).toBeUndefined();
  });
});
