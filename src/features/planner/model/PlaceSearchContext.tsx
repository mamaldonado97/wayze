import { createContext, use, type ReactNode } from 'react';
import type { PlaceSearch } from '../../../domain/places';

const PlaceSearchContext = createContext<PlaceSearch | undefined>(undefined);

interface PlaceSearchProviderProps {
  readonly placeSearch: PlaceSearch;
  readonly children: ReactNode;
}

export function PlaceSearchProvider({ placeSearch, children }: PlaceSearchProviderProps) {
  return <PlaceSearchContext value={placeSearch}>{children}</PlaceSearchContext>;
}

/** The address and airport search the trip form suggests from. */
export function usePlaceSearch(): PlaceSearch {
  const placeSearch = use(PlaceSearchContext);
  if (placeSearch === undefined) {
    throw new Error('usePlaceSearch must be used inside a PlaceSearchProvider');
  }
  return placeSearch;
}
