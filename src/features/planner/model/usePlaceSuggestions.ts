import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { formatAirportName, searchAirports, type AddressSuggestion } from '../../../domain/places';
import { useDebouncedValue } from '../../../shared/hooks';
import { usePlaceSearch } from './PlaceSearchContext';
import {
  buildAddressSuggestionsView,
  buildAirportSuggestionsView,
  findAddressSuggestion,
  type SuggestionsView,
} from './placeSuggestions';

// Photon's public server asks for fair use: ask only after a pause in the typing and a few letters.
const ADDRESS_SEARCH_DELAY_MILLISECONDS = 400;
const MINIMUM_ADDRESS_QUERY_LENGTH = 3;

interface SuggestionsParams {
  readonly text: string;
  /** Searches only while the traveller is typing in the field, never for a restored draft. */
  readonly isTyping: boolean;
}

export interface AddressSuggestions extends SuggestionsView {
  readonly findSuggestion: (optionId: string) => AddressSuggestion | undefined;
}

/** Address suggestions for what is typed in the accommodation or starting point field. */
export function useAddressSuggestions(
  params: SuggestionsParams & { readonly isLocated: boolean },
): AddressSuggestions {
  const placeSearch = usePlaceSearch();
  const query = useDebouncedValue(params.text.trim(), ADDRESS_SEARCH_DELAY_MILLISECONDS);
  const isSearchEnabled = params.isTyping && query.length >= MINIMUM_ADDRESS_QUERY_LENGTH;
  const search = useQuery({
    queryKey: ['addressSuggestions', query],
    queryFn: ({ signal }) => placeSearch.searchAddresses({ query, signal }),
    enabled: isSearchEnabled,
    staleTime: Infinity,
    retry: false,
  });
  const result = isSearchEnabled ? search.data : undefined;
  return {
    ...buildAddressSuggestionsView({
      isSearchEnabled,
      isSearching: search.isFetching,
      result,
      isLocated: params.isLocated,
    }),
    findSuggestion: (optionId) => findAddressSuggestion(result, optionId),
  };
}

export interface AirportSuggestions extends SuggestionsView {
  /** The airport's name as written in the form, for the option picked. */
  readonly findAirportName: (optionId: string) => string | undefined;
}

/** Airports from the bundled list, loaded the first time one is typed. */
export function useAirportSuggestions(params: SuggestionsParams): AirportSuggestions {
  const placeSearch = usePlaceSearch();
  const catalog = useQuery({
    queryKey: ['airportCatalog'],
    queryFn: () => placeSearch.loadAirports(),
    enabled: params.isTyping,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const airports = catalog.data;
  const hasQuery = params.isTyping && params.text.trim() !== '';
  const matches = useMemo(
    () => (hasQuery && airports !== undefined ? searchAirports(airports, params.text) : undefined),
    [airports, hasQuery, params.text],
  );
  return {
    ...buildAirportSuggestionsView({ hasQuery, matches }),
    findAirportName: (optionId) => {
      const airport = matches?.find((match) => match.iataCode === optionId);
      return airport === undefined ? undefined : formatAirportName(airport);
    },
  };
}
