import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { PlaceSearch } from '../../../../domain/places';
import type { Trip } from '../../../../domain/trip';
import type { ParsedTripRequest } from '../../../../schema';
import {
  applyFoundLocations,
  findMissingLocations,
  listTripPositions,
  listUnlocatedEntries,
  type FoundLocation,
  type LocationSearch,
} from './missingLocations';

const NOTHING_TO_LOCATE: LocationSearch = { entries: [], tripPositions: [], destination: '' };
const NOTHING_FOUND: readonly FoundLocation[] = [];

function buildLocationSearch(trip: Trip | undefined): LocationSearch {
  return trip === undefined
    ? NOTHING_TO_LOCATE
    : {
        entries: listUnlocatedEntries(trip),
        tripPositions: listTripPositions(trip),
        destination: trip.overview.destination,
      };
}

interface MissingLocationsParams {
  readonly placeSearch: PlaceSearch;
  /** The form and the answer, once it is a valid trip. */
  readonly valid:
    | { readonly request: ParsedTripRequest; readonly plan: unknown; readonly trip: Trip }
    | undefined;
}

/**
 * Locates what the AI's valid answer left without a position. The trip can be
 * saved without them too: when the search fails or there is no connection,
 * they are simply reported as not located.
 */
export function useMissingLocations({ placeSearch, valid }: MissingLocationsParams) {
  const search = useMemo(() => buildLocationSearch(valid?.trip), [valid]);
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
  const locatedEntries = located?.applied.map((location) => location.entry) ?? [];
  return {
    isLocating: query.isFetching,
    /** How many entries the AI left without a position. */
    missingCount: search.entries.length,
    locatedCount: locatedEntries.length,
    unlocatedNames: search.entries
      .filter((entry) => !locatedEntries.includes(entry))
      .map((entry) => entry.name),
    /** The plan to save, with the positions found; `undefined` until the answer is valid. */
    plan: located?.plan,
  };
}
