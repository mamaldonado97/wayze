import { describe, expect, it } from 'vitest';
import {
  adjustTripItinerary,
  type DayChangesByDate,
  type TripDecisions,
} from '../src/domain/replanning';
import type { IsoDate } from '../src/domain/schedule';
import { getStopId, type Bookings } from '../src/domain/trip';
import { findBookingTimeDeficit } from '../src/features/itinerary/model/bookingTimeDeficit';
import { buildDayChangesView } from '../src/features/itinerary/model/dayChangesView';
import {
  buildDayClosureWarnings,
  buildDayDeficitView,
} from '../src/features/itinerary/model/dayDeficitView';
import {
  buildDelaySheetContext,
  evaluateDelay,
} from '../src/features/itinerary/model/delaySheetView';
import { buildAdjustItineraryView } from '../src/features/itinerary/model/adjustItineraryView';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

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
const noDecisions: TripDecisions = { mealSelections: {}, bookings: {}, dayChanges: {} };
const bookings: Bookings = { L11: { time: '15:00', note: undefined } };
const decisions: TripDecisions = { mealSelections: {}, bookings, dayChanges };

/**
 * What the screens pass as decisions: the whole current trip, whose `trip` is
 * already adjusted. The views must read the plan from `plannedTrip` only.
 */
const currentTrip = { ...decisions, trip: adjustTripItinerary(plannedTrip, decisions) };

describe('the replanning views', () => {
  it('find nothing to warn about in a plan just imported, whatever meal option is chosen', () => {
    for (const day of plannedTrip.days) {
      const meals = plannedTrip.itinerary.filter(
        (stop) => stop.date === day.date && stop.kind === 'meal',
      );
      const choices = [
        {},
        ...meals.flatMap((meal) =>
          meal.mealOptionIds.map((optionId) => ({ [getStopId(meal)]: optionId })),
        ),
      ];
      for (const mealSelections of choices) {
        const params = {
          plannedTrip,
          tripId: 'trip',
          date: day.date,
          decisions: { ...noDecisions, mealSelections },
          today: undefined,
        };
        expect(buildDayDeficitView(params)).toBeUndefined();
        expect(buildDayClosureWarnings(params)).toEqual([]);
      }
    }
  });

  it('measure a new delay from the plan, not from the day already adjusted', () => {
    const params = {
      plannedTrip,
      tripId: 'trip',
      date: LAST_DAY,
      stopId: LX_FACTORY_STOP_ID,
      minutes: 10,
    };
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
      title: 'No llegáis a la salida al aeropuerto: faltan 59 min.',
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
        'Con esta hora no llegáis a la salida al aeropuerto: faltan 59 min. Al ajustar el itinerario eliges qué ver de paso o saltar.',
      adjustLink: `/viaje/trip/dia/${LAST_DAY}/ajustar?retraso=0`,
    });
    expect(deficitAt('16:')).toBeUndefined();
  });

  it('also say that a missed booking makes them miss the flight', () => {
    const params = {
      plannedTrip,
      tripId: 'trip',
      date: LAST_DAY,
      decisions: {
        mealSelections: {},
        bookings: { L11: { time: '14:00', note: undefined } },
        dayChanges: {},
      },
    };
    const impact = evaluateDelay({ ...params, stopId: '3-3', minutes: 120 });
    expect(impact).toMatchObject({ kind: 'misses' });
    const flightWarning: unknown = expect.stringContaining(
      'Tampoco llegáis a la salida al aeropuerto',
    );
    expect(impact).toMatchObject({ alsoMissed: [flightWarning] });
    const change = {
      changeId: 'late',
      createdAt: '2026-12-13T13:00:00.000Z',
      createdBy: undefined,
      adjustments: [{ kind: 'delay', stopId: '3-3', minutes: 120 }],
    } as const;
    const saved = { ...params.decisions, dayChanges: { [LAST_DAY]: [change] } };
    expect(buildDayDeficitView({ ...params, decisions: saved, today: undefined })).toMatchObject({
      alsoMissed: [flightWarning],
    });
  });

  describe('«Ajustar itinerario» without visits to skip', () => {
    // Only lunch (12:15, 90 min) before the monastery, booked too early to reach.
    const buildView = (options: {
      time: string;
      lunchMinutes?: number;
      leftOutStopIds?: ReadonlySet<string>;
      dayChanges?: DayChangesByDate;
    }) =>
      buildAdjustItineraryView({
        plannedTrip: {
          ...plannedTrip,
          itinerary: plannedTrip.itinerary
            .filter((stop) => stop.date !== LAST_DAY || stop.order >= 3)
            .map((stop) =>
              stop.date === LAST_DAY && stop.order === 3
                ? { ...stop, durationMinutes: options.lunchMinutes ?? stop.durationMinutes }
                : stop,
            ),
        },
        decisions: {
          mealSelections: {},
          bookings: { L11: { time: options.time, note: undefined } },
          dayChanges: options.dayChanges ?? {},
        },
        date: LAST_DAY,
        fromStopId: undefined,
        delayMinutes: 0,
        chosenModes: new Map(),
        shortenedMealIds: new Set(),
        leftOutStopIds: options.leftOutStopIds ?? new Set(),
      });

    it('says that a meal can be shortened', () => {
      const view = buildView({ time: '13:40' });
      expect(view?.stops).toEqual([]);
      expect(view?.meals).toHaveLength(1);
      // Shortening it is enough: nothing has to be left out.
      expect(view?.lastResorts).toEqual([]);
      expect(view?.missing).toBe(
        'Faltan 15 min: no hay paradas que saltar, pero se puede acortar una comida.',
      );
    });

    it('does not offer to shorten a meal already shortened', () => {
      const dayChangesWithShortLunch: DayChangesByDate = {
        [LAST_DAY]: [
          {
            changeId: 'short-lunch',
            createdAt: '',
            createdBy: undefined,
            adjustments: [{ kind: 'mealDuration', stopId: '3-3', minutes: 45 }],
          },
        ],
      };
      const view = buildView({ time: '13:00', dayChanges: dayChangesWithShortLunch });
      expect(view?.meals).toEqual([]);
      expect(view?.lastResorts).not.toEqual([]);
    });

    it('offers the meal and the booking as a last resort when nothing else is enough', () => {
      const options = { time: '13:00', lunchMinutes: 45 };
      const view = buildView(options);
      expect(view?.meals).toEqual([]);
      expect(view?.missing).toMatch(/^Faltan 10 min, y no basta con saltar visitas/);
      expect(view?.adjustments).toEqual([]);
      const [lunch, monastery] = view?.lastResorts ?? [];
      expect(lunch?.label).toMatch(/^Saltar /);
      expect(monastery?.label).toMatch(/^Renunciar a .* \(reservado\)$/);

      const withoutLunch = buildView({
        ...options,
        leftOutStopIds: new Set([lunch?.stopId ?? '']),
      });
      expect(withoutLunch?.adjustments).toEqual([
        { kind: 'stopMode', stopId: lunch?.stopId, mode: 'skipped' },
      ]);
      expect(withoutLunch?.coversDeficit).toBe(true);
    });

    it('lists a booking given up among the changes, to bring it back', () => {
      const options = { time: '13:00', lunchMinutes: 45 };
      const monasteryId = buildView(options)?.lastResorts[1]?.stopId ?? '';
      const view = buildView({ ...options, leftOutStopIds: new Set([monasteryId]) });
      expect(view).toMatchObject({ coversDeficit: true, outcome: 'Se queda fuera del día.' });

      const changes = (time: string) =>
        buildDayChangesView({
          plannedTrip,
          date: LAST_DAY,
          decisions: {
            mealSelections: {},
            bookings: { L11: { time, note: undefined } },
            dayChanges: {
              [LAST_DAY]: [
                {
                  changeId: 'give-up',
                  createdAt: '',
                  createdBy: undefined,
                  adjustments: view?.adjustments ?? [],
                },
              ],
            },
          },
        })?.rows;
      expect(changes('13:00')).toMatchObject([
        { detail: 'saltada', restore: { stopId: monasteryId } },
      ]);
      expect(changes('15:00')).toMatchObject([{ detail: 'por la reserva' }]);
    });

    it('says when nothing is left to leave out', () => {
      const view = buildAdjustItineraryView({
        plannedTrip: {
          ...plannedTrip,
          itinerary: plannedTrip.itinerary.filter(
            (stop) => stop.date !== LAST_DAY || stop.kind === 'departure' || stop.order === 1,
          ),
        },
        decisions: noDecisions,
        date: LAST_DAY,
        fromStopId: '3-1',
        delayMinutes: 900,
        chosenModes: new Map(),
        shortenedMealIds: new Set(),
      });
      expect(view?.lastResorts).toEqual([]);
      expect(view?.missing).toMatch(/no queda nada que saltar/);
    });
  });

  describe('leaving late for a first stop that is booked', () => {
    // Without the stops before it, the monastery (14:00) is the first of the day.
    const jeronimosFirst = {
      ...plannedTrip,
      itinerary: plannedTrip.itinerary.filter((stop) => stop.date !== LAST_DAY || stop.order >= 4),
    };
    const params = {
      plannedTrip: jeronimosFirst,
      tripId: 'trip',
      date: LAST_DAY,
      decisions: {
        mealSelections: {},
        bookings: { L11: { time: '14:00', note: undefined } },
        dayChanges: {},
      },
    };
    const late = { ...params, stopId: '3-4', minutes: 15, isUnderWay: false };

    it('says it is missed', () => {
      const context = buildDelaySheetContext({
        ...params,
        now: atLisbonTime(`${LAST_DAY}T13:30`),
        visitedStopIds: [],
      });
      expect(context).toMatchObject({ stopId: '3-4', isUnderWay: false });
      expect(evaluateDelay(late)).toMatchObject({
        kind: 'fits',
        missedBooking: {
          title: 'No llegáis a Mosteiro dos Jerónimos',
          detail:
            'Tenéis la reserva a las 14:00 y llegaréis 15 min tarde. Llamad o cambiadla si podéis.',
        },
      });
    });

    it('adds up the delays already reported', () => {
      const change = {
        changeId: 'late',
        createdAt: '2026-12-13T13:00:00.000Z',
        createdBy: undefined,
        adjustments: [{ kind: 'delay', stopId: '3-4', minutes: 10 }],
      } as const;
      const decisions = { ...params.decisions, dayChanges: { [LAST_DAY]: [change] } };
      const detail: unknown = expect.stringContaining('llegaréis 25 min tarde');
      expect(evaluateDelay({ ...late, decisions })).toMatchObject({ missedBooking: { detail } });
    });

    it('says nothing once they are there, or without a booked time', () => {
      expect(evaluateDelay({ ...late, isUnderWay: true }).missedBooking).toBeUndefined();
      const decisions = { ...params.decisions, bookings: {} };
      expect(evaluateDelay({ ...late, decisions }).missedBooking).toBeUndefined();
    });
  });

  describe('a delay that pushes dinner past closing time', () => {
    const secondDay = '2026-12-12' as IsoDate;
    const wonderland = plannedTrip.itinerary.find(
      (stop) => stop.date === secondDay && stop.refId === 'L09',
    );
    if (wonderland === undefined) {
      throw new Error('The Lisbon fixture changed');
    }
    const wonderlandStopId = getStopId(wonderland);
    const delayParams = {
      plannedTrip,
      tripId: 'trip',
      decisions: noDecisions,
      date: secondDay,
      stopId: wonderlandStopId,
    };

    it('still fits a short delay without warnings', () => {
      expect(evaluateDelay({ ...delayParams, minutes: 15 })).toMatchObject({
        kind: 'fits',
        closures: [],
      });
    });

    it('says when the delay misses the sunset', () => {
      const viewpoint = plannedTrip.itinerary.find(
        (stop) => stop.date === secondDay && stop.refId === 'L08',
      );
      const chiado = plannedTrip.itinerary.find(
        (stop) => stop.date === secondDay && stop.refId === 'L07',
      );
      if (viewpoint === undefined || chiado === undefined) {
        throw new Error('The Lisbon fixture changed');
      }
      const delayAtChiado = { ...delayParams, stopId: getStopId(chiado) };
      expect(evaluateDelay({ ...delayAtChiado, minutes: 15 })).toMatchObject({ closures: [] });
      const sunsetWarning: unknown = expect.stringMatching(
        /^Miradouro de São Pedro de Alcântara: llegaréis después del atardecer, a las 17:45 /,
      );
      // Planned until 16:15, plus the delay and the 10-minute walk.
      expect(evaluateDelay({ ...delayAtChiado, minutes: 80 })).toMatchObject({
        kind: 'fits',
        closures: [sunsetWarning],
      });
    });

    it('misses the restaurant before it closes, which «Ajustar itinerario» can recover', () => {
      // Wonderland until 00:55 and 15 min by taxi: dinner at 01:10. Cervejaria Ramiro
      // closes at midnight, so the 90 min dinner, which may end 15 min later, had to start by 22:45.
      expect(evaluateDelay({ ...delayParams, minutes: 240 })).toEqual({
        kind: 'misses',
        minutesMissing: 145,
        anchor: 'Cervejaria Ramiro antes de que cierre',
        alsoMissed: [],
      });
    });

    it('warns on the day once the delay is saved, and leads to «Ajustar itinerario»', () => {
      const dayChangesWithDelay: DayChangesByDate = {
        [secondDay]: [
          {
            changeId: 'late',
            createdAt: '2026-12-12T18:25:00.000Z',
            createdBy: undefined,
            adjustments: [{ kind: 'delay', stopId: wonderlandStopId, minutes: 105 }],
          },
        ],
      };
      const params = {
        plannedTrip,
        tripId: 'trip',
        date: secondDay,
        decisions: { ...noDecisions, dayChanges: dayChangesWithDelay },
        today: undefined,
      };
      expect(buildDayDeficitView(params)).toMatchObject({
        title: 'No llegáis a Cervejaria Ramiro antes de que cierre: faltan 10 min.',
        adjustLink: `/viaje/trip/dia/${secondDay}/ajustar?retraso=0`,
      });
      // Not twice: the closing time is the warning.
      expect(buildDayClosureWarnings(params)).toEqual([]);
    });

    it('offers a shorter dinner and another restaurant to recover it', () => {
      const adjustParams = {
        plannedTrip,
        decisions: noDecisions,
        date: secondDay,
        fromStopId: wonderlandStopId,
        delayMinutes: 105,
        chosenModes: new Map(),
      };
      const view = buildAdjustItineraryView({ ...adjustParams, shortenedMealIds: new Set() });
      expect(view).toMatchObject({
        headline: 'No llegáis a Cervejaria Ramiro antes de que cierre',
        anchorDeadline:
          'Para que os dé tiempo en Cervejaria Ramiro hay que empezar a comer a las 22:45 como muy tarde.',
        stopsTitle: 'Paradas hasta Cervejaria Ramiro',
        coversDeficit: false,
      });
      const dinnerStopId = view?.closingMealStopId;
      expect(dinnerStopId).toBeDefined();
      expect(view?.meals.map((meal) => meal.stopId)).toContain(dinnerStopId);
      // A 45 min dinner can start at 23:30: the 10 min are recovered.
      const shorter = buildAdjustItineraryView({
        ...adjustParams,
        shortenedMealIds: new Set([dinnerStopId ?? '']),
      });
      expect(shorter?.coversDeficit).toBe(true);
    });
  });
});
