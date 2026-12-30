import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import type { Trip } from '../src/domain/trip';
import { validatePlanValue } from '../src/features/import';
import { buildIdleGapsMessage, findIdleGaps } from '../src/features/import/model/v4/idleGaps';
import { loadV4Plan, loadV4Request } from './fixtures/v4Fixture';

const ARRIVAL_DATE = '2026-12-11';
const SATURDAY = '2026-12-12' as IsoDate;
const DEPARTURE_DATE = '2026-12-13' as IsoDate;

function loadTrip(): Trip {
  const { trip } = validatePlanValue({ request: loadV4Request(), plan: loadV4Plan() });
  if (trip === undefined) {
    throw new Error('The Lisbon fixture must be valid');
  }
  return trip;
}

/** The Lisbon trip without the stops of a day that start within some hours. */
function withoutStops(date: string, fromHour: number, toHour: number): Trip {
  const trip = loadTrip();
  return {
    ...trip,
    itinerary: trip.itinerary.filter(
      (stop) =>
        stop.date !== date || stop.startTime < fromHour * 60 || stop.startTime >= toHour * 60,
    ),
  };
}

function withPace(trip: Trip, pace: Trip['overview']['pace']): Trip {
  return { ...trip, overview: { ...trip.overview, pace } };
}

describe('long free stretches of a plan', () => {
  it('finds none in a full trip, nor before arriving at night or after leaving', () => {
    expect(findIdleGaps(loadTrip(), [])).toEqual([]);
  });

  it('finds an empty afternoon, counted from the end of the previous transfer', () => {
    const trip = withoutStops(SATURDAY, 14, 20);
    const previous = trip.itinerary.filter(
      (stop) => stop.date === SATURDAY && stop.startTime < 14 * 60,
    );
    const last = previous.at(-1);
    const [gap, ...others] = findIdleGaps(trip, []);
    expect(others).toEqual([]);
    expect(gap?.date).toBe(SATURDAY);
    expect(gap?.startMinutes).toBe((last?.endTime ?? 0) + (last?.transferToNext.minutes ?? 0));
    expect(gap?.endMinutes).toBeLessThanOrEqual(20 * 60);
  });

  it('finds a day that ends too early', () => {
    const gaps = findIdleGaps(withoutStops(SATURDAY, 13, 24), []);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]?.endMinutes).toBe(20 * 60);
  });

  it('finds a day that starts too late', () => {
    const gaps = findIdleGaps(withoutStops(SATURDAY, 0, 14), []);
    expect(gaps[0]?.startMinutes).toBe(10 * 60);
  });

  it('says nothing of the days asked to be left free', () => {
    expect(findIdleGaps(withoutStops(SATURDAY, 13, 24), [SATURDAY])).toEqual([]);
  });

  it('allows longer stretches on a relaxed trip', () => {
    const trip = loadTrip();
    const [first] = trip.itinerary.filter((stop) => stop.date === SATURDAY);
    if (first === undefined) {
      throw new Error('Saturday must have stops');
    }
    // Free from 16:30 to 20:00: three hours and a half.
    const lastStop = {
      ...first,
      startTime: 9 * 60,
      endTime: 16 * 60 + 30,
      durationMinutes: 7 * 60 + 30,
      transferToNext: { ...first.transferToNext, minutes: 0 },
    };
    const shortDay = {
      ...trip,
      itinerary: trip.itinerary.flatMap((stop) =>
        stop === first ? [lastStop] : stop.date === SATURDAY ? [] : [stop],
      ),
    };
    expect(findIdleGaps(withPace(shortDay, 'normal'), [])).toHaveLength(1);
    expect(findIdleGaps(withPace(shortDay, 'relaxed'), [])).toEqual([]);
  });

  it('asks the AI for a correction of the days and places only', () => {
    const message = buildIdleGapsMessage([
      { date: DEPARTURE_DATE, startMinutes: 13 * 60 + 55, endMinutes: 18 * 60 },
    ]);
    expect(message).toContain('- 2026-12-13, de 13:55 a 18:00');
    expect(message).toContain('"formato": "wayze-correccion-v4"');
    expect(message).toContain('lugares, dias y avisos');
    expect(message).not.toContain(ARRIVAL_DATE);
  });
});
