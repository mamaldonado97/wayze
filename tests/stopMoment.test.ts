import { describe, expect, it } from 'vitest';
import { buildDayScheduleInput, rescheduleDay, type DayAdjustment } from '../src/domain/replanning';
import type { IsoDate } from '../src/domain/schedule';
import type { Trip } from '../src/domain/trip';
import { at } from './fixtures/belemDay';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const SECOND_DAY = '2026-12-12' as IsoDate;
const SUNSET_PLACE_ID = 'L08';
const CHIADO_STOP_ID = '2-9';
const EVENING_PLACE_ID = 'L09';

/** The second day in Lisbon, with Wonderland (planned at 17:55) described by `events`. */
function buildTrip(events: string | undefined, eveningNotes?: string): Trip {
  const trip = loadLisbonTrip();
  return {
    ...trip,
    days: trip.days.map((day) => (day.date === SECOND_DAY ? { ...day, events } : day)),
    itinerary: trip.itinerary.map((stop) =>
      stop.date === SECOND_DAY && stop.refId === EVENING_PLACE_ID
        ? { ...stop, notes: eveningNotes }
        : stop,
    ),
  };
}

function listMissed(trip: Trip, delayMinutes: number) {
  const adjustments: DayAdjustment[] = [
    { kind: 'delay', stopId: CHIADO_STOP_ID, minutes: delayMinutes },
  ];
  const { missedMoments } = rescheduleDay(
    buildDayScheduleInput({
      trip,
      date: SECOND_DAY,
      mealSelections: {},
      bookings: {},
      adjustments,
    }),
  );
  return missedMoments.map(({ stopId, moment }) => ({
    placeId: trip.itinerary.find(
      (stop) => `${String(stop.dayNumber)}-${String(stop.order)}` === stopId,
    )?.refId,
    ...moment,
  }));
}

describe('the sunset and the events of a day', () => {
  it('are reached as planned', () => {
    expect(listMissed(buildTrip('18:00: concierto'), 0)).toEqual([]);
  });

  it('misses the sunset at a place best seen then', () => {
    expect(listMissed(buildTrip(undefined), 90)).toEqual([
      expect.objectContaining({ placeId: SUNSET_PLACE_ID, kind: 'sunset' }),
    ]);
  });

  it.each([
    ['in the events of the day', buildTrip('18:00: concierto en el parque')],
    ['in the notes of the stop', buildTrip(undefined, 'El concierto empieza a las 18:00.')],
  ])('misses an event whose time is %s', (_where, trip) => {
    expect(listMissed(trip, 60)).toContainEqual({
      placeId: EVENING_PLACE_ID,
      kind: 'event',
      time: at('18:00'),
    });
  });

  it.each([
    ['another time', '20:00: concierto'],
    ['the start of a time window', 'Entrada gratis de 18:00 a 20:00'],
    ['when something ends', 'Mercado de 10:00 a 18:00 y museo 10:00-18:00, hasta las 18:00'],
    ['no time', 'Fiesta local'],
  ])('does not take %s for an event', (_what, events) => {
    const missed = listMissed(buildTrip(events), 60);
    expect(missed.filter(({ kind }) => kind === 'event')).toEqual([]);
  });
});
