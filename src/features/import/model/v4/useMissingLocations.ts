import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { PlaceSearch } from '../../../../domain/places';
import type { Trip } from '../../../../domain/trip';
import type { ParsedTripRequest } from '../../../../schema';
import {
  applyFoundLocations,
  findMissingLocations,
  listTripPositions,
  listUnlocatedBase,
  listUnlocatedEntries,
  type FoundLocation,
  type LocationSearch,
  type UnlocatedEntry,
} from './missingLocations';

const NOTHING_TO_LOCATE: LocationSearch = { entries: [], tripPositions: [], destination: '' };
const NOTHING_FOUND: readonly FoundLocation[] = [];

/** The form and the answer, once it is a valid trip. */
interface ValidAnswer {
  readonly request: ParsedTripRequest;
  readonly plan: unknown;
  readonly trip: Trip;
}

function buildLocationSearch(valid: ValidAnswer | undefined): LocationSearch {
  return valid === undefined
    ? NOTHING_TO_LOCATE
    : {
        // The base goes first: the start and end of every day depend on it.
        entries: [...listUnlocatedBase(valid), ...listUnlocatedEntries(valid.trip)],
        tripPositions: listTripPositions(valid.trip),
        destination: valid.trip.overview.destination,
      };
}

interface MissingLocationsParams {
  readonly placeSearch: PlaceSearch;
  readonly valid: ValidAnswer | undefined;
}

/**
 * Locates what the AI's valid answer left without a position. The trip can be
 * saved without them too: when the search fails or there is no connection,
 * they are simply reported as not located.
 */
export function useMissingLocations({ placeSearch, valid }: MissingLocationsParams) {
  const search = useMemo(() => buildLocationSearch(valid), [valid]);
  const query = useQuery({
    queryKey: ['missingLocations', search],
    queryFn: ({ signal }) => findMissingLocations(search, { placeSearch, signal }),
    enabled: search.entries.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const locations = query.data ?? NOTHING_FOUND;
  const located = useMemo(
    () =>
      valid === undefined
        ? undefined
        : applyFoundLocations({ request: valid.request, plan: valid.plan, locations }),
    [valid, locations],
  );
  const locatedEntries: readonly UnlocatedEntry[] =
    located?.applied.map((location) => location.entry) ?? [];
  const unlocated = search.entries.filter((entry) => !locatedEntries.includes(entry));
  return {
    isLocating: query.isFetching,
    /** How many entries the AI left without a position. */
    missingCount: search.entries.length,
    locatedCount: locatedEntries.length,
    unlocatedNames: unlocated
      .filter((entry) => entry.listKey !== 'viaje')
      .map((entry) => entry.name),
    /** Unlike the rest, the base is still on the map, in an approximate position. */
    unlocatedBaseAddress: unlocated.find((entry) => entry.listKey === 'viaje')?.address,
    /** The plan to save, with the positions found; `undefined` until the answer is valid. */
    plan: located?.plan,
  };
}
