import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { getItineraryFocus, getStopId } from '../src/domain/trip';
import { buildNextStopView } from '../src/features/itinerary/model/nextStopView';
import { at } from './fixtures/belemDay';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

const SECOND_DAY = '2026-12-12' as IsoDate;
const WONDERLAND_ID = 'L09';
const DINNER_ID = 'R07';
const lisbon = loadLisbonTrip();

/** The second night in Lisbon: Wonderland until 23:30, 15 min by taxi and a late dinner at 00:20. */
const trip = {
  ...lisbon,
  itinerary: lisbon.itinerary.map((stop) => {
    if (stop.date !== SECOND_DAY) {
      return stop;
    }
    return stop.refId === WONDERLAND_ID
      ? { ...stop, endTime: at('23:30'), durationMinutes: at('23:30') - stop.startTime }
      : stop.refId === DINNER_ID
        ? { ...stop, startTime: at('00:20'), endTime: at('01:50') }
        : stop;
  }),
};

function viewAt(lisbonTime: string) {
  const now = atLisbonTime(lisbonTime);
  return buildNextStopView({
    trip,
    tripId: 'trip',
    date: SECOND_DAY,
    now,
    focus: getItineraryFocus({ trip, now, visitedStopIds: [] }),
    mealSelections: {},
  });
}

function findDinner() {
  const dinner = trip.itinerary.find(
    (stop) => stop.date === SECOND_DAY && stop.refId === DINNER_ID,
  );
  if (dinner === undefined) {
    throw new Error('The Lisbon fixture changed');
  }
  return dinner;
}

describe('a next stop just after midnight', () => {
  it.each([
    ['2026-12-12T22:00', 'Sal a las 00:05 · 15 min de trayecto'],
    ['2026-12-12T23:50', 'Sal a las 00:05 · 15 min de trayecto'],
    ['2026-12-13T00:02', 'Sal a las 00:05 · 15 min de trayecto'],
    ['2026-12-13T00:10', 'Sal ya · 15 min de trayecto'],
  ])('at %s says «%s»', (time, leaveHint) => {
    const view = viewAt(time);
    expect(view?.stopId).toBe(getStopId(findDinner()));
    expect(view?.leaveHint).toBe(leaveHint);
    expect(view?.directionsUrl).toBeDefined();
  });

  it('says the evening time to leave for a stop in the first minutes of the day', () => {
    const early = {
      ...trip,
      itinerary: trip.itinerary.map((stop) =>
        stop === findDinner() ? { ...stop, startTime: at('00:10') } : stop,
      ),
    };
    const now = atLisbonTime('2026-12-12T23:00');
    const view = buildNextStopView({
      trip: early,
      tripId: 'trip',
      date: SECOND_DAY,
      now,
      focus: getItineraryFocus({ trip: early, now, visitedStopIds: [] }),
      mealSelections: {},
    });
    expect(view?.leaveHint).toBe('Sal a las 23:55 · 15 min de trayecto');
  });
});
