import { normalizeSearchText, type PlaceSearch } from '../../../../domain/places';
import { buildAddressQuery, calculateStraightLineMeters } from '../../../../domain/routing';
import {
  getTripBaseAddress,
  type Coordinates,
  type Trip,
  type VerifiedLocation,
} from '../../../../domain/trip';
import {
  isEmptyJsonValue,
  UNVERIFIED_FIELDS_COLUMN,
  type ParsedTripRequest,
} from '../../../../schema';
import { fail } from '../../../../shared/lib';
import { validatePlanValue } from './validatePlan';

/**
 * What the AI could not locate, and where it is in the plan's JSON: a place, a
 * restaurant or, in `viaje` (whose `index` is always 0), the trip's base.
 */
export interface UnlocatedEntry {
  readonly listKey: 'lugares' | 'restaurantes' | 'viaje';
  readonly index: number;
  readonly name: string;
  readonly address: string | undefined;
}

export interface FoundLocation {
  readonly entry: UnlocatedEntry;
  readonly coordinates: Coordinates;
}

function isJsonObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listUnlocatedIn(
  listKey: UnlocatedEntry['listKey'],
  locations: readonly VerifiedLocation[],
): UnlocatedEntry[] {
  return locations.flatMap(({ name, address, coordinates }, index) =>
    coordinates === undefined ? [{ listKey, index, name, address }] : [],
  );
}

/** What the AI left without a position, in the order of the plan. */
export function listUnlocatedEntries(trip: Trip): UnlocatedEntry[] {
  return [
    ...listUnlocatedIn('lugares', trip.places),
    ...listUnlocatedIn('restaurantes', trip.restaurants),
  ];
}

/**
 * The accommodation (or starting point), when neither the form nor the AI
 * located it: its position in the trip is then only the middle of the places.
 */
export function listUnlocatedBase(params: {
  readonly request: ParsedTripRequest;
  readonly plan: unknown;
  readonly trip: Trip;
}): UnlocatedEntry[] {
  const { request, plan, trip } = params;
  const address = getTripBaseAddress(trip.overview);
  const planTrip = isJsonObject(plan) && isJsonObject(plan.viaje) ? plan.viaje : {};
  const isLocated =
    (request.aloj_lat !== undefined && request.aloj_lng !== undefined) ||
    !(isEmptyJsonValue(planTrip.aloj_lat) || isEmptyJsonValue(planTrip.aloj_lng));
  return address === undefined || isLocated
    ? []
    : [{ listKey: 'viaje', index: 0, name: address, address }];
}

/** Where the trip is known to happen, to tell a good result from a namesake in another city. */
export function listTripPositions(trip: Trip): Coordinates[] {
  return [
    trip.overview.accommodationCoordinates,
    ...[...trip.places, ...trip.restaurants].flatMap((location) => location.coordinates ?? []),
  ];
}

/** Far enough for an excursion, near enough to leave out the same street in another region. */
const MAXIMUM_DISTANCE_TO_TRIP_METERS = 50_000;
/** Left out of the comparison: OpenStreetMap and the AI disagree on them ("Rua de Martim Vaz"). */
const STREET_CONNECTORS: readonly string[] =
  'a al d da das de del della den der des di do dos du e el i l la las le les los of the y'.split(
    ' ',
  );

function listWords(text: string): string[] {
  return normalizeSearchText(text)
    .split(/[^\p{Letter}\p{Number}]+/u)
    .filter((word) => /\p{Letter}/u.test(word) && !/\d/.test(word))
    .filter((word) => !STREET_CONNECTORS.includes(word));
}

/** Photon always answers something, so its result must name the street (or the place) asked for. */
function isSameLocation(entry: UnlocatedEntry, foundAddress: string): boolean {
  const searchedWords = listWords(entry.address?.split(',')[0] ?? entry.name);
  const foundWords = new Set(listWords(foundAddress));
  return searchedWords.length > 0 && searchedWords.every((word) => foundWords.has(word));
}

function isNearTrip(coordinates: Coordinates, tripPositions: readonly Coordinates[]): boolean {
  return tripPositions.some(
    (position) =>
      calculateStraightLineMeters(position, coordinates) <= MAXIMUM_DISTANCE_TO_TRIP_METERS,
  );
}

// Photon's public server is free and asks for fair use: one search at a time, with a pause.
const PAUSE_BETWEEN_SEARCHES_MILLISECONDS = 1000;
const SEARCH_TIMEOUT_MILLISECONDS = 8000;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export interface LocationSearch {
  readonly entries: readonly UnlocatedEntry[];
  readonly tripPositions: readonly Coordinates[];
  readonly destination: string;
}

/**
 * Looks up, by address, what the AI could not locate. Only results on the same
 * street and near the trip are taken. The first failed search ends it, with
 * what was found so far: the service is down or is asking us to stop.
 */
export async function findMissingLocations(
  { entries, tripPositions, destination }: LocationSearch,
  options: { readonly placeSearch: PlaceSearch; readonly signal: AbortSignal },
): Promise<FoundLocation[]> {
  const found: FoundLocation[] = [];
  for (const [position, entry] of entries.entries()) {
    if (position > 0) {
      await wait(PAUSE_BETWEEN_SEARCHES_MILLISECONDS);
    }
    options.signal.throwIfAborted();
    const query = buildAddressQuery(entry.address ?? entry.name, destination);
    const result = await Promise.race([
      options.placeSearch.searchAddresses({ query, signal: options.signal }),
      wait(SEARCH_TIMEOUT_MILLISECONDS).then(() => fail('unavailable' as const)),
    ]);
    if (!result.ok) {
      return found;
    }
    const match = result.value.find(
      (suggestion) =>
        isSameLocation(entry, suggestion.address) &&
        isNearTrip(suggestion.coordinates, tripPositions),
    );
    if (match !== undefined) {
      found.push({ entry, coordinates: match.coordinates });
    }
  }
  return found;
}

/** The plan with one position filled in; it stays unverified, since it comes from the address. */
function addLocation(plan: unknown, { entry, coordinates }: FoundLocation): unknown {
  const list = isJsonObject(plan) ? plan[entry.listKey] : undefined;
  if (isJsonObject(plan) && entry.listKey === 'viaje' && isJsonObject(list)) {
    const base = { aloj_lat: coordinates.latitude, aloj_lng: coordinates.longitude };
    return { ...plan, viaje: { ...list, ...base } };
  }
  if (!isJsonObject(plan) || !Array.isArray(list)) {
    return plan;
  }
  const locatedList = list.map((item: unknown, index) => {
    if (index !== entry.index || !isJsonObject(item)) {
      return item;
    }
    const listed: unknown = item[UNVERIFIED_FIELDS_COLUMN];
    const listedText = typeof listed === 'string' ? listed.split(';') : [];
    const unverified: unknown[] = Array.isArray(listed) ? listed : listedText;
    return {
      ...item,
      lat: coordinates.latitude,
      lng: coordinates.longitude,
      [UNVERIFIED_FIELDS_COLUMN]: [...new Set([...unverified, 'lat', 'lng'])],
    };
  });
  return { ...plan, [entry.listKey]: locatedList };
}

/**
 * The plan with the positions found, except any that would make it invalid:
 * the traveller must never lose a good plan to a position the app got wrong.
 */
export function applyFoundLocations(params: {
  readonly request: ParsedTripRequest;
  readonly plan: unknown;
  readonly locations: readonly FoundLocation[];
}): { readonly plan: unknown; readonly applied: readonly FoundLocation[] } {
  let { plan } = params;
  const applied: FoundLocation[] = [];
  for (const location of params.locations) {
    const locatedPlan = addLocation(plan, location);
    if (validatePlanValue({ request: params.request, plan: locatedPlan }).trip !== undefined) {
      plan = locatedPlan;
      applied.push(location);
    }
  }
  return { plan, applied };
}
