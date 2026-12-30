import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressSuggestion, PlaceSearch } from '../src/domain/places';
import type { Trip } from '../src/domain/trip';
import { parseStoredTrip, validatePlanValue } from '../src/features/import';
import {
  applyFoundLocations,
  findMissingLocations,
  listTripPositions,
  listUnlocatedBase,
  listUnlocatedEntries,
  type UnlocatedEntry,
} from '../src/features/import/model/v4/missingLocations';
import { buildDayMapView } from '../src/features/map/model/dayMapView';
import { createFakePlaceSearch } from './fakes/fakePlaceSearch';
import { lisbonText } from './fixtures/lisbonTrip';
import { loadV4Plan, loadV4Request, type JsonObject } from './fixtures/v4Fixture';

const LISBON = { latitude: 38.71, longitude: -9.137 };
const PORTO = { latitude: 41.149, longitude: -8.61 };

function suggest(address: string, coordinates = LISBON): AddressSuggestion {
  return { title: address, detail: '', address, coordinates };
}

function entryAt(address: string | undefined, name = 'Café'): UnlocatedEntry {
  return { listKey: 'restaurantes', index: 0, name, address };
}

function search(entries: readonly UnlocatedEntry[], placeSearch: PlaceSearch) {
  return findMissingLocations(
    { entries, tripPositions: [LISBON], destination: 'Lisboa' },
    { placeSearch, signal: new AbortController().signal },
  );
}

function validTrip(plan: unknown): Trip {
  const { trip } = validatePlanValue({ request: loadV4Request(), plan });
  if (trip === undefined) {
    throw new Error('The plan should be valid');
  }
  return trip;
}

function withoutPosition(plan: JsonObject, key: 'lugares' | 'restaurantes', index: number) {
  const item = (plan[key] as JsonObject[])[index] ?? {};
  Object.assign(item, { lat: null, lng: null });
  return plan;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('looking up what the AI could not locate', () => {
  it.each([
    ['Rua Martim Vaz 80, Lisboa', 'Rua de Martim Vaz 80, 1150-306 Lisboa, Portugal'],
    ['Largo da Sé 1, Lisboa', 'Sé de Lisboa, Largo da Sé, Lisboa, Portugal'],
    ['Rua do Crucifixo 94, Lisboa', 'Restaurante Baixa, Rua do Crucifixo 94, Lisboa'],
  ])('takes a result on the same street: %s', async (address, foundAddress) => {
    const { placeSearch } = createFakePlaceSearch({ addresses: [suggest(foundAddress)] });
    expect(await search([entryAt(address)], placeSearch)).toEqual([
      { entry: entryAt(address), coordinates: LISBON },
    ]);
  });

  it('leaves out another street, and the same street far from the trip', async () => {
    const { placeSearch } = createFakePlaceSearch({
      addresses: [
        suggest('The Green Affair, Rua Serpa Pinto 15A, Lisboa'),
        suggest('Rua dos Sapateiros, Porto', PORTO),
      ],
    });
    expect(await search([entryAt('Rua dos Sapateiros 111, Lisboa')], placeSearch)).toEqual([]);
    // Nothing to compare: any result could be wrong.
    expect(await search([entryAt('1-2-3, Lisboa')], placeSearch)).toEqual([]);
  });

  it('searches by name without an address', async () => {
    const { placeSearch, searchedQueries } = createFakePlaceSearch({
      addresses: [suggest('Copélia, Rua de São Lázaro 120, Lisboa')],
    });
    expect(await search([entryAt(undefined, 'Copélia')], placeSearch)).toHaveLength(1);
    expect(searchedQueries).toEqual(['Copélia, Lisboa']);
  });

  it('asks one at a time, with a pause, and stops at the first failure', async () => {
    const searchAddresses = vi
      .fn<PlaceSearch['searchAddresses']>()
      .mockResolvedValueOnce({ ok: true, value: [suggest('Rua Augusta, Lisboa')] })
      .mockResolvedValue({ ok: false, error: 'unavailable' });
    const placeSearch = { ...createFakePlaceSearch().placeSearch, searchAddresses };
    const entries = [entryAt('Rua Augusta 1'), entryAt('Rua Augusta 2'), entryAt('Rua Augusta 3')];
    const searching = search(entries, placeSearch);
    await vi.advanceTimersByTimeAsync(900);
    expect(searchAddresses).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await searching).toHaveLength(1);
    expect(searchAddresses).toHaveBeenCalledTimes(2);
  });

  it('does not wait forever for an answer', async () => {
    const placeSearch: PlaceSearch = {
      ...createFakePlaceSearch().placeSearch,
      searchAddresses: () => new Promise(() => undefined),
    };
    const searching = search([entryAt('Rua Augusta 1')], placeSearch);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await searching).toEqual([]);
  });
});

describe('a plan with places without a position', () => {
  it('is valid, and lists them', () => {
    const plan = withoutPosition(withoutPosition(loadV4Plan(), 'lugares', 0), 'restaurantes', 1);
    const trip = validTrip(plan);
    expect(listUnlocatedEntries(trip)).toMatchObject([
      { listKey: 'lugares', index: 0 },
      { listKey: 'restaurantes', index: 1 },
    ]);
    expect(trip.places[0]?.unverifiedFields).toEqual(expect.arrayContaining(['lat', 'lng']));
    expect(listTripPositions(trip)).toHaveLength(trip.places.length + trip.restaurants.length - 1);
  });

  it('takes the positions found, but never one that breaks the plan', () => {
    const plan = withoutPosition(loadV4Plan(), 'restaurantes', 0);
    const entry = { ...entryAt(undefined), index: 0 };
    const request = loadV4Request();
    const good = applyFoundLocations({
      request,
      plan,
      locations: [{ entry, coordinates: { latitude: 38.7101, longitude: -9.1372 } }],
    });
    expect(good.applied).toHaveLength(1);
    expect(validTrip(good.plan).restaurants[0]?.coordinates?.latitude).toBe(38.7101);
    const bad = applyFoundLocations({ request, plan, locations: [{ entry, coordinates: PORTO }] });
    expect(bad).toEqual({ plan, applied: [] });
  });

  it('looks up the accommodation only when nobody located it', () => {
    const request = { ...loadV4Request(), aloj_lat: undefined, aloj_lng: undefined };
    const plan = loadV4Plan();
    const list = (params: { request: ReturnType<typeof loadV4Request>; plan: JsonObject }) =>
      listUnlocatedBase({ ...params, trip: validTrip(params.plan) });
    expect(list({ request, plan })).toEqual([]);

    Object.assign(plan.viaje as JsonObject, { aloj_lat: null, aloj_lng: null });
    const [entry, ...others] = list({ request, plan });
    expect(others).toEqual([]);
    expect(entry).toMatchObject({ listKey: 'viaje', address: request.aloj_direccion });
    const picked = { aloj_lat: 38.718, aloj_lng: -9.138 };
    expect(list({ request: { ...request, ...picked }, plan })).toEqual([]);

    if (entry === undefined) {
      throw new Error('The accommodation should be missing');
    }
    const coordinates = { latitude: 38.7181, longitude: -9.1382 };
    const located = applyFoundLocations({ request, plan, locations: [{ entry, coordinates }] });
    const { trip } = validatePlanValue({ request, plan: located.plan });
    expect(trip?.overview.accommodationCoordinates).toEqual(coordinates);
    // The notice that its position is approximate goes with it.
    expect(trip?.notices.some((notice) => notice.refId === 'ALOJAMIENTO')).toBe(false);
  });

  it('names on the map the stops it cannot show', () => {
    const trip = parseStoredTrip(lisbonText);
    const stop = trip?.itinerary.find((candidate) => candidate.kind === 'activity');
    if (trip === undefined || stop === undefined) {
      throw new Error('The Lisbon fixture changed');
    }
    const places = trip.places.map((place) =>
      place.id === stop.refId ? { ...place, coordinates: undefined } : place,
    );
    const view = buildDayMapView({
      trip: { ...trip, places },
      tripId: 'trip',
      date: stop.date,
      selections: {},
    });
    expect(view.unlocatedTitles).toContain(stop.title);
    expect(view.points.map((point) => point.title)).not.toContain(stop.title);
  });
});
