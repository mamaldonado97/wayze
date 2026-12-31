import { describe, expect, it } from 'vitest';
import {
  adjustTripItinerary,
  buildDayScheduleInput,
  type TripDecisions,
} from '../src/domain/replanning';
import { rerouteLeg } from '../src/domain/replanning/rerouteLeg';
import type { IsoDate } from '../src/domain/schedule';
import { getStopId, type MealSelections } from '../src/domain/trip';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const LAST_DAY = '2026-12-13' as IsoDate;
const BREAKFAST_STOP_ID = '3-1';
const LX_FACTORY_STOP_ID = '3-2';
const LUNCH_STOP_ID = '3-3';
const JERONIMOS_STOP_ID = '3-4';

const start = { latitude: 38.7, longitude: -9.2 };
/** A point about `minutes` on foot north of the start (1 min ≈ 55.6 m in a straight line). */
function walkAway(minutes: number) {
  return { from: start, to: { latitude: start.latitude + minutes * 0.0005, longitude: -9.2 } };
}

describe('rerouteLeg', () => {
  it('adds to a walk, or takes from it, what the new path changes', () => {
    const walk = { mode: 'walk', minutes: 12 } as const;
    expect(rerouteLeg(walk, walkAway(10), walkAway(16))).toEqual({ mode: 'walk', minutes: 18 });
    expect(rerouteLeg(walk, walkAway(10), walkAway(5))).toEqual({ mode: 'walk', minutes: 7 });
    // Never below what the new path takes.
    const brisk = { mode: 'walk', minutes: 4 } as const;
    expect(rerouteLeg(brisk, walkAway(10), walkAway(5))).toEqual({ mode: 'walk', minutes: 5 });
  });

  it('makes a ride longer in proportion, but no longer than walking', () => {
    const ride = { mode: 'tram', minutes: 20 } as const;
    expect(rerouteLeg(ride, walkAway(40), walkAway(60))).toEqual({ mode: 'tram', minutes: 30 });
    expect(rerouteLeg(ride, walkAway(5), walkAway(30))).toEqual({ mode: 'tram', minutes: 30 });
    expect(rerouteLeg(ride, walkAway(40), walkAway(30))).toEqual(ride);
  });

  it('walks instead of riding when only the new path is short', () => {
    const ride = { mode: 'taxi', minutes: 15 } as const;
    expect(rerouteLeg(ride, walkAway(40), walkAway(10))).toEqual({ mode: 'walk', minutes: 10 });
    // The plan chose to ride a short way (slopes, luggage): it still does.
    expect(rerouteLeg(ride, walkAway(15), walkAway(10))).toEqual(ride);
  });

  it('never leaves the car behind, however near the restaurant is', () => {
    const drive = { mode: 'car', minutes: 15 } as const;
    expect(rerouteLeg(drive, walkAway(40), walkAway(10))).toEqual(drive);
  });

  it('walks to a restaurant elsewhere when the plan did not move', () => {
    const none = { mode: 'none', minutes: 0 } as const;
    expect(rerouteLeg(none, walkAway(0), walkAway(0))).toEqual(none);
    expect(rerouteLeg(none, walkAway(0), walkAway(8))).toEqual({ mode: 'walk', minutes: 8 });
  });
});

describe('choosing another restaurant', () => {
  const trip = loadLisbonTrip();

  function listLegs(mealSelections: MealSelections) {
    const { stops } = buildDayScheduleInput({
      trip,
      date: LAST_DAY,
      mealSelections,
      bookings: {},
      adjustments: [],
    });
    return new Map(stops.map((stop) => [stop.stopId, stop.transferToNext]));
  }

  it('keeps the legs of the plan with its main restaurant', () => {
    expect(listLegs({ [LUNCH_STOP_ID]: 'R13' })).toEqual(listLegs({}));
  });

  it('estimates the legs to and from it, and no others', () => {
    const planned = listLegs({});
    const chosen = listLegs({ [LUNCH_STOP_ID]: 'R14' });
    const changed = [...chosen].filter(([, leg]) => leg.isEstimated).map(([stopId]) => stopId);
    expect(changed).toEqual([LX_FACTORY_STOP_ID, LUNCH_STOP_ID]);
    // Nearer to the monastery.
    expect(chosen.get(LUNCH_STOP_ID)?.minutes).toBeLessThan(
      planned.get(LUNCH_STOP_ID)?.minutes ?? 0,
    );
    expect(chosen.get(BREAKFAST_STOP_ID)).toEqual(planned.get(BREAKFAST_STOP_ID));
  });

  it('moves what follows on the day, with the new distance', () => {
    const decisions: TripDecisions = {
      mealSelections: { [LUNCH_STOP_ID]: 'FAR' },
      bookings: {},
      dayChanges: {},
    };
    const main = trip.restaurants.find((restaurant) => restaurant.id === 'R13');
    if (main?.coordinates === undefined) {
      throw new Error('The Lisbon fixture changed');
    }
    const far = {
      ...main,
      id: 'FAR',
      coordinates: { latitude: main.coordinates.latitude + 0.01, longitude: -9.2015 },
    };
    const farTrip = {
      ...trip,
      restaurants: [...trip.restaurants, far],
      itinerary: trip.itinerary.map((stop) =>
        getStopId(stop) === LUNCH_STOP_ID
          ? { ...stop, mealOptionIds: [...stop.mealOptionIds, 'FAR'] }
          : stop,
      ),
    };
    const findStop = (itinerary: typeof trip.itinerary, stopId: string) =>
      itinerary.find((stop) => getStopId(stop) === stopId);
    const { itinerary } = adjustTripItinerary(farTrip, decisions);
    const plannedLunch = findStop(trip.itinerary, LUNCH_STOP_ID);
    const lunch = findStop(itinerary, LUNCH_STOP_ID);
    expect(lunch?.transferToNext.isEstimated).toBe(true);
    expect(lunch?.transferToNext.distanceMeters).toBeGreaterThan(
      plannedLunch?.transferToNext.distanceMeters ?? Infinity,
    );
    expect(findStop(itinerary, JERONIMOS_STOP_ID)?.startTime).toBeGreaterThan(
      findStop(trip.itinerary, JERONIMOS_STOP_ID)?.startTime ?? Infinity,
    );
  });
});
