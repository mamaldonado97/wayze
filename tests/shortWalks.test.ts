import { describe, expect, it } from 'vitest';
import { measureMissedStartMinutes } from '../src/domain/schedule';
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
  it('takes what the rule gives, marked as an estimate', () => {
    const { trip, issues } = validate(loadV4Plan());
    expect(issues).toEqual([]);
    // The AI wrote 10 min for some 920 m.
    expect(
      findStop(trip?.itinerary, 'Padrão dos Descobrimentos (exterior)').transferToNext,
    ).toMatchObject({
      mode: 'walk',
      minutes: 17,
      isEstimated: true,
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
    ).toMatchObject({ minutes: 25, isEstimated: true });
    expect(findStop(trip?.itinerary, 'Wonderland Lisboa').startTime).toBe(17 * 60 + 55);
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

describe('measureMissedStartMinutes', () => {
  const stop = (fields: {
    fixedStartTime?: number;
    durationMinutes: number;
    transferMinutes: number;
    isFixedTimeFlexible?: boolean;
    latestStartTime?: number;
  }) => ({ fixedStartTime: undefined, ...fields });

  it('adds up how late the fixed times and the latest starts are reached', () => {
    expect(
      measureMissedStartMinutes([
        stop({ fixedStartTime: 600, durationMinutes: 60, transferMinutes: 20 }),
        // Reached at 11:20: 10 min late.
        stop({ fixedStartTime: 670, durationMinutes: 30, transferMinutes: 10 }),
        // The fixed one keeps its 11:10, so this one starts at 11:50: 5 min after its latest start.
        stop({ durationMinutes: 0, transferMinutes: 0, latestStartTime: 705 }),
      ]),
    ).toBe(15);
  });

  it('leaves out a meal, which moves back, and a day that cannot be laid out', () => {
    expect(
      measureMissedStartMinutes([
        stop({ fixedStartTime: 600, durationMinutes: 60, transferMinutes: 20 }),
        stop({
          fixedStartTime: 670,
          durationMinutes: 30,
          transferMinutes: 10,
          isFixedTimeFlexible: true,
        }),
      ]),
    ).toBe(0);
    expect(measureMissedStartMinutes([stop({ durationMinutes: 30, transferMinutes: 0 })])).toBe(0);
  });
});
