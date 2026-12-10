import { describe, expect, it } from 'vitest';
import {
  adjustTripItinerary,
  type DayChangesByDate,
  type TripDecisions,
} from '../src/domain/replanning';
import type { IsoDate } from '../src/domain/schedule';
import type { Bookings } from '../src/domain/trip';
import { findBookingTimeDeficit } from '../src/features/itinerary/model/bookingTimeDeficit';
import { buildDayChangesView } from '../src/features/itinerary/model/dayChangesView';
import { buildDayDeficitView } from '../src/features/itinerary/model/dayDeficitView';
import { evaluateDelay } from '../src/features/itinerary/model/delaySheetView';
import { buildAdjustItineraryView } from '../src/features/itinerary/model/adjustItineraryView';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const LAST_DAY = '2026-12-13' as IsoDate;
const LX_FACTORY_STOP_ID = '3-2';
const plannedTrip = loadLisbonTrip();

const dayChanges: DayChangesByDate = {
  [LAST_DAY]: [
    {
      changeId: 'first-delay',
      createdAt: '2026-12-13T11:30:00.000Z',
      createdBy: undefined,
      adjustments: [{ kind: 'delay', stopId: LX_FACTORY_STOP_ID, minutes: 30 }],
    },
  ],
};
const bookings: Bookings = { L11: { time: '15:00', note: undefined } };
const decisions: TripDecisions = { mealSelections: {}, bookings, dayChanges };

/**
 * What the screens pass as decisions: the whole current trip, whose `trip` is
 * already adjusted. The views must read the plan from `plannedTrip` only.
 */
const currentTrip = { ...decisions, trip: adjustTripItinerary(plannedTrip, decisions) };

describe('the replanning views', () => {
  it('measure a new delay from the plan, not from the day already adjusted', () => {
    const params = { plannedTrip, date: LAST_DAY, stopId: LX_FACTORY_STOP_ID, minutes: 10 };
    expect(evaluateDelay({ ...params, decisions: currentTrip })).toEqual(
      evaluateDelay({ ...params, decisions }),
    );
  });

  it('recover time, list the changes and warn from the plan too', () => {
    const recoverParams = {
      plannedTrip,
      date: LAST_DAY,
      fromStopId: undefined,
      delayMinutes: 0,
      chosenModes: new Map(),
      shortenedMealIds: new Set<string>(),
    };
    expect(buildAdjustItineraryView({ ...recoverParams, decisions: currentTrip })).toEqual(
      buildAdjustItineraryView({ ...recoverParams, decisions }),
    );
    const changesParams = { plannedTrip, date: LAST_DAY };
    expect(buildDayChangesView({ ...changesParams, decisions: currentTrip })).toEqual(
      buildDayChangesView({ ...changesParams, decisions }),
    );
    const deficitParams = { plannedTrip, tripId: 'trip', date: LAST_DAY, today: undefined };
    expect(buildDayDeficitView({ ...deficitParams, decisions: currentTrip })).toEqual(
      buildDayDeficitView({ ...deficitParams, decisions }),
    );
  });

  it('warn about a day that a booking pushes past the flight, and link to recover it', () => {
    const late = buildDayDeficitView({
      plannedTrip,
      tripId: 'trip',
      date: LAST_DAY,
      decisions: { ...decisions, bookings: { L11: { time: '16:00', note: undefined } } },
      today: undefined,
    });
    expect(late).toMatchObject({
      title: 'No llegáis a la salida al aeropuerto: faltan 47 min.',
      adjustLink: `/viaje/trip/dia/${LAST_DAY}/ajustar?retraso=0`,
    });
    expect(
      buildDayDeficitView({
        plannedTrip,
        tripId: 'trip',
        date: LAST_DAY,
        decisions: { mealSelections: {}, bookings: {}, dayChanges: {} },
        today: undefined,
      }),
    ).toBeUndefined();
  });

  it('says whether a booking time makes the day miss a fixed time', () => {
    const deficitAt = (time: string) =>
      findBookingTimeDeficit({
        plannedTrip,
        tripId: 'trip',
        decisions: { mealSelections: {}, bookings: {}, dayChanges: {} },
        reservationId: 'L11',
        time,
      });
    expect(deficitAt('14:30')).toBeUndefined();
    expect(deficitAt('16:00')).toEqual({
      warning:
        'Con esta hora no llegáis a la salida al aeropuerto: faltan 47 min. Al ajustar el itinerario eliges qué ver de paso o saltar.',
      adjustLink: `/viaje/trip/dia/${LAST_DAY}/ajustar?retraso=0`,
    });
    expect(deficitAt('16:')).toBeUndefined();
  });
});
