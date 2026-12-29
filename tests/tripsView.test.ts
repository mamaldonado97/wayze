import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { getStopId, listStopsChangedByVisit, type StoredTrip } from '../src/domain/trip';
import { buildTripsView } from '../src/features/trips/model/tripsView';
import { atLisbonTime, lisbonText, loadLisbonTrip } from './fixtures/lisbonTrip';

const trip = loadLisbonTrip();

function storeTrip(tripId: string, changes: Partial<StoredTrip> = {}): StoredTrip {
  return {
    tripId,
    trip,
    sourceText: lisbonText,
    mealSelections: {},
    bookings: {},
    dayChanges: {},
    visitedStopIds: [],
    visitTimes: {},
    savedAt: '2026-11-28T10:00:00.000Z',
    storage: { kind: 'cloud', role: 'owner', ownerEmail: 'ana@example.com' },
    ...changes,
  };
}

/** The same trip on other dates: only the cards read them. */
function storeTripOn(startDate: string, endDate: string): StoredTrip {
  const overview = {
    ...trip.overview,
    startDate: startDate as IsoDate,
    endDate: endDate as IsoDate,
  };
  return storeTrip(startDate, { trip: { ...trip, overview } });
}

describe('buildTripsView', () => {
  it('features the trip under way, with the next stop and when to leave', () => {
    const now = atLisbonTime('2026-12-12T11:05');
    const { featured } = buildTripsView([storeTrip('lisbon')], now);
    expect(featured?.state).toBe('En curso, día 2 de 3');
    expect(featured?.actionLabel).toBe('Ver el día');
    expect(featured?.nextStop?.time).toBe('11:12');
    expect(featured?.nextStop?.title).toContain('Santa Luzia');
    expect(featured?.nextStop?.hint).toMatch(/^Sal .*de trayecto$/);
  });

  it('follows the stops ticked off, as the day screen does', () => {
    const now = atLisbonTime('2026-12-12T11:05');
    const lunch = trip.itinerary.find(
      (stop) => stop.date === '2026-12-12' && stop.kind === 'meal' && stop.startTime > 12 * 60,
    );
    const visitedStopIds = listStopsChangedByVisit({
      trip,
      stopId: lunch === undefined ? '' : getStopId(lunch),
      isVisited: true,
    });
    const { featured } = buildTripsView([storeTrip('lisbon', { visitedStopIds })], now);
    expect(featured?.nextStop?.title).not.toContain('Santa Luzia');
  });

  it('says the date of a next stop on another day, and nothing once every stop is over', () => {
    const lateEvening = buildTripsView([storeTrip('lisbon')], atLisbonTime('2026-12-12T23:50'));
    expect(lateEvening.featured?.nextStop?.hint).toBe('dom, 13 dic');
    const afterFlight = buildTripsView([storeTrip('lisbon')], atLisbonTime('2026-12-13T23:30'));
    expect(afterFlight.featured?.nextStop).toBeUndefined();
  });

  it('features the nearest trip when none is under way, and sorts the rest', () => {
    const trips = [
      storeTripOn('2027-03-27', '2027-03-29'),
      storeTripOn('2026-10-02', '2026-10-05'),
      storeTripOn('2027-01-14', '2027-01-18'),
      storeTripOn('2026-11-07', '2026-11-08'),
    ];
    const view = buildTripsView(trips, atLisbonTime('2026-12-12T11:05'));
    expect(view.featured).toMatchObject({
      state: 'Faltan 33 días',
      dates: '14–18 ene',
      nextStop: undefined,
      actionLabel: 'Ver el viaje',
      pendingReservations: '1 entrada por reservar',
    });
    expect(view.upcoming).toMatchObject([
      { startDay: '27', startMonth: 'mar', dates: '27–29 mar, faltan 105 días' },
    ]);
    // The latest first, with the year and nothing left to book.
    expect(view.past).toMatchObject([
      { dates: '7–8 nov 2026', pendingReservations: undefined },
      { dates: '2–5 oct 2026' },
    ]);
  });

  it('names tomorrow and a day trip under way', () => {
    const tomorrow = storeTripOn('2026-12-13', '2026-12-13');
    expect(buildTripsView([tomorrow], atLisbonTime('2026-12-12T10:00')).featured?.state).toBe(
      'Empieza mañana',
    );
    expect(buildTripsView([tomorrow], atLisbonTime('2026-12-13T10:00')).featured?.state).toBe(
      'Es hoy',
    );
  });

  it('says which trips belong to someone else', () => {
    const now = atLisbonTime('2026-12-01T10:00');
    const notes = [
      storeTrip('mine'),
      storeTrip('device', { storage: { kind: 'device' } }),
      storeTrip('shared', {
        storage: { kind: 'cloud', role: 'reader', ownerEmail: 'ana@example.com' },
      }),
    ].map((storedTrip) => buildTripsView([storedTrip], now).featured?.sharedNote);
    expect(notes).toEqual([undefined, undefined, 'Compartido contigo']);
  });
});
