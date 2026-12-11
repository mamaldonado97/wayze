import { describe, expect, it } from 'vitest';
import { buildTripDocumentText, parseStoredTrip, validatePlanValue } from '../src/features/import';
import { correctImpossibleWalk, isImpossibleLeg } from '../src/domain/routing';
import type { TransferMode } from '../src/domain/trip';
import {
  loadV4Plan,
  loadV4Request,
  loadV4RequestValue,
  type JsonObject,
} from './fixtures/v4Fixture';

const start = { latitude: 38.7, longitude: -9.2 };
const METERS_PER_DEGREE = 111_195;
function metersAway(meters: number) {
  return { latitude: start.latitude + meters / METERS_PER_DEGREE, longitude: start.longitude };
}

describe('correctImpossibleWalk', () => {
  const correct = (mode: TransferMode, minutes: number, meters: number) =>
    correctImpossibleWalk({ mode, minutes }, start, metersAway(meters));

  it.each(['walk', 'none'] as const)('estimates a «%s» of a kilometre in a minute', (mode) => {
    expect(correct(mode, 1, 1000)).toEqual({ mode: 'walk', minutes: 18 });
  });

  it('leaves a believable walk, a short one, a ride, and one too long to be meant', () => {
    expect(correct('walk', 10, 1000)).toBeUndefined();
    expect(correct('walk', 1, 400)).toBeUndefined();
    expect(correct('taxi', 1, 1000)).toBeUndefined();
    expect(correct('walk', 5, 20_000)).toBeUndefined();
  });
});

describe('isImpossibleLeg', () => {
  const isImpossible = (mode: TransferMode, minutes: number, kilometers: number) =>
    isImpossibleLeg({ mode, minutes }, start, metersAway(kilometers * 1000));

  it('is one that crosses the country in minutes', () => {
    expect(isImpossible('walk', 15, 270)).toBe(true);
    expect(isImpossible('metro', 15, 270)).toBe(true);
    expect(isImpossible('train', 30, 270)).toBe(true);
  });

  it('is not an excursion, an airport or a train to another city', () => {
    expect(isImpossible('bus', 60, 70)).toBe(false);
    expect(isImpossible('taxi', 20, 25)).toBe(false);
    expect(isImpossible('train', 75, 270)).toBe(false);
    expect(isImpossible('metro', 1, 10)).toBe(false);
  });
});

describe('an imported plan', () => {
  /** The walk from the Senhora do Monte viewpoint to Graça, with Graça `meters` north of it. */
  function buildPlan(meters: number) {
    const plan = loadV4Plan();
    const [viewpoint, graca] = plan.lugares as JsonObject[];
    const stops = (plan.dias as { paradas: JsonObject[] }[])[1]?.paradas ?? [];
    const stop = stops[1];
    if (viewpoint === undefined || graca === undefined || stop === undefined) {
      throw new Error('The Lisbon fixture changed');
    }
    graca.lat = (viewpoint.lat as number) + meters / METERS_PER_DEGREE;
    graca.lng = viewpoint.lng;
    stop.traslado_min = 1;
    // The longer walk moves the rest of the morning.
    for (const later of stops.slice(2)) {
      later.hora_inicio = null;
    }
    return plan;
  }

  const findWalk = (trip: ReturnType<typeof parseStoredTrip>) =>
    trip?.itinerary.find((stop) => stop.refId === 'L01')?.transferToNext;

  it('gets an impossible walk put right without asking the AI', () => {
    const report = validatePlanValue({ request: loadV4Request(), plan: buildPlan(1000) });
    expect(report.issues).toEqual([]);
    expect(findWalk(report.trip)).toMatchObject({ minutes: 18, isEstimated: true });
  });

  it('already saved opens as it was when the impossible leg has no remedy', () => {
    const plan = buildPlan(300_000);
    const report = validatePlanValue({ request: loadV4Request(), plan });
    expect(report.issues.map((issue) => issue.code)).toContain('IMPOSSIBLE_TRANSFER');
    const sourceText = buildTripDocumentText({ request: loadV4RequestValue(), plan });
    expect(findWalk(parseStoredTrip(sourceText))).toMatchObject({ minutes: 1 });
  });
});
