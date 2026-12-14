import { describe, expect, it } from 'vitest';
import { measureDayTimeMisses } from '../src/domain/schedule';
import type { ItineraryStop } from '../src/domain/trip';
import { validatePlanValue } from '../src/features/import';
import { loadV4Plan, loadV4Request, type JsonObject } from './fixtures/v4Fixture';

function validate(plan: JsonObject) {
  return validatePlanValue({ request: loadV4Request(), plan });
}

function findStop(stops: readonly ItineraryStop[] | undefined, title: string): ItineraryStop {
  const stop = stops?.find((candidate) => candidate.title === title);
  if (stop === undefined) {
    throw new Error(`The Lisbon fixture has no stop titled ${title}`);
  }
  return stop;
}

describe('walks the AI made too short', () => {
  it('takes what the rule gives, shown like any other walk', () => {
    const { trip, issues } = validate(loadV4Plan());
    expect(issues).toEqual([]);
    // The AI wrote 10 min for some 920 m.
    expect(
      findStop(trip?.itinerary, 'Padrão dos Descobrimentos (exterior)').transferToNext,
    ).toMatchObject({
      mode: 'walk',
      minutes: 17,
      isEstimated: false,
    });
    // 12 min for 520 m is close enough to the rule's 9: left as written.
    expect(findStop(trip?.itinerary, 'Comida en la Baixa').transferToNext).toMatchObject({
      minutes: 12,
      isEstimated: false,
    });
  });

  it('only lengthens a walk as far as the next fixed time allows', () => {
    const { trip, issues } = validate(loadV4Plan());
    // 28 min by the rule, but Wonderland starts at 17:55: 25 min still reach it.
    expect(issues).toEqual([]);
    expect(
      findStop(trip?.itinerary, 'Miradouro de São Pedro de Alcântara').transferToNext,
    ).toMatchObject({ minutes: 25, isEstimated: false });
    expect(findStop(trip?.itinerary, 'Wonderland Lisboa').startTime).toBe(17 * 60 + 55);
  });

  it('does not lengthen a walk so much that the next visit ends after closing', () => {
    const plan = loadV4Plan();
    // The Torre de Belém, visited inside and closing at 17:25: the Padrão ends at 16:45, and
    // the visit takes 25 min, so the walk may take 15 min, not the 17 the rule gives.
    const torre = (plan.lugares as JsonObject[]).find((place) => place.id === 'L14') ?? {};
    torre.recomendacion = 'gratis';
    torre.horario_dias_viaje = {
      ...(torre.horario_dias_viaje as JsonObject),
      '2026-12-13': '09:30-17:25',
    };
    const { trip, issues } = validate(plan);
    expect(issues).toEqual([]);
    expect(
      findStop(trip?.itinerary, 'Padrão dos Descobrimentos (exterior)').transferToNext,
    ).toMatchObject({ minutes: 15, isEstimated: false });
  });

  it('does not lengthen a walk so much that a sunset visit is reached after the sunset', () => {
    const plan = loadV4Plan();
    // The Padrão from 16:45 to 17:05: with the AI's 10 min, the Torre de Belém (a sunset place)
    // starts at 17:15, a minute before the sunset; the rule's 17 min would miss it.
    const belemDay = (plan.dias as JsonObject[]).find((day) => day.fecha === '2026-12-13') ?? {};
    const padrao = (belemDay.paradas as JsonObject[])[5] ?? {};
    padrao.hora_inicio = '16:45';
    const { trip, issues } = validate(plan);
    expect(issues).toEqual([]);
    expect(trip?.days.find((day) => day.date === '2026-12-13')?.sunset).toBe(17 * 60 + 16);
    expect(
      findStop(trip?.itinerary, 'Padrão dos Descobrimentos (exterior)').transferToNext,
    ).toMatchObject({ minutes: 11, isEstimated: false });
    expect(findStop(trip?.itinerary, 'Torre de Belém (exterior)').startTime).toBe(17 * 60 + 16);
  });

  it('counts the slopes when the AI says the terrain is hilly', () => {
    const plan = loadV4Plan();
    (plan.viaje as JsonObject).terreno = 'Cuestas';
    const { trip, issues } = validate(plan);
    expect(issues).toEqual([]);
    expect(trip?.overview.terrain).toBe('hilly');
    expect(
      findStop(trip?.itinerary, 'Padrão dos Descobrimentos (exterior)').transferToNext.minutes,
    ).toBe(21);
  });

  it('reads a plan without terrain as flat', () => {
    expect(validate(loadV4Plan()).trip?.overview.terrain).toBe('flat');
  });
});

describe('measureDayTimeMisses', () => {
  const stop = (fields: {
    fixedStartTime?: number;
    durationMinutes: number;
    transferMinutes: number;
    isFixedTimeFlexible?: boolean;
    latestStartTime?: number;
    openingIntervals?: readonly { startMinutes: number; endMinutes: number }[];
    closingMarginMinutes?: number;
  }) => ({ fixedStartTime: undefined, ...fields });

  it('adds up how late the fixed times and the latest starts are reached', () => {
    expect(
      measureDayTimeMisses([
        stop({ fixedStartTime: 600, durationMinutes: 60, transferMinutes: 20 }),
        // Reached at 11:20: 10 min late.
        stop({ fixedStartTime: 670, durationMinutes: 30, transferMinutes: 10 }),
        // The fixed one keeps its 11:10, so this one starts at 11:50: 5 min after its latest start.
        stop({ durationMinutes: 0, transferMinutes: 0, latestStartTime: 705 }),
      ]).lateMinutes,
    ).toBe(15);
  });

  it('leaves out a meal, which moves back, and a day that cannot be laid out', () => {
    expect(
      measureDayTimeMisses([
        stop({ fixedStartTime: 600, durationMinutes: 60, transferMinutes: 20 }),
        stop({
          fixedStartTime: 670,
          durationMinutes: 30,
          transferMinutes: 10,
          isFixedTimeFlexible: true,
        }),
      ]),
    ).toEqual({ lateMinutes: 0, stopsOutsideOpeningHours: 0 });
    expect(measureDayTimeMisses([stop({ durationMinutes: 30, transferMinutes: 0 })])).toEqual({
      lateMinutes: 0,
      stopsOutsideOpeningHours: 0,
    });
  });

  it('counts the stops that fall when their place is closed, with the kitchen margin', () => {
    const lunchUntil = (closing: number, closingMarginMinutes: number) =>
      measureDayTimeMisses([
        stop({ fixedStartTime: 720, durationMinutes: 0, transferMinutes: 0 }),
        // Lunch from 12:00 to 13:30.
        stop({
          durationMinutes: 90,
          transferMinutes: 0,
          openingIntervals: [{ startMinutes: 720, endMinutes: closing }],
          closingMarginMinutes,
        }),
      ]).stopsOutsideOpeningHours;
    expect(lunchUntil(810, 0)).toBe(0);
    expect(lunchUntil(800, 0)).toBe(1);
    // The kitchen closes 15 min before the restaurant: a 13:20 closing is enough.
    expect(lunchUntil(800, 15)).toBe(0);
  });
});
