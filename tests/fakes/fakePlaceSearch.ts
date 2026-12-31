import type { AddressSuggestion, Airport, PlaceSearch } from '../../src/domain/places';

export const LISBON_AIRPORT: Airport = {
  iataCode: 'LIS',
  name: 'Lisbon Humberto Delgado Airport',
  city: 'Lisboa',
  countryCode: 'PT',
  coordinates: { latitude: 38.7813, longitude: -9.1359 },
  otherNames: 'Lisbon, Lisboa, Portela',
};

export const PORTO_AIRPORT: Airport = {
  iataCode: 'OPO',
  name: 'Francisco de Sá Carneiro Airport',
  city: 'Oporto',
  countryCode: 'PT',
  coordinates: { latitude: 41.2481, longitude: -8.6814 },
  otherNames: 'Porto',
};

export const LONDON_AIRPORT: Airport = {
  iataCode: 'LHR',
  name: 'London Heathrow Airport',
  city: 'Londres',
  countryCode: 'GB',
  coordinates: { latitude: 51.4706, longitude: -0.4619 },
  otherNames: 'London',
};

export const LISBON_ACCOMMODATION: AddressSuggestion = {
  title: 'Rua Martim Vaz 80',
  detail: '1150-245 Lisboa, Portugal',
  address: 'Rua Martim Vaz 80, 1150-245 Lisboa, Portugal',
  coordinates: { latitude: 38.716677, longitude: -9.138248 },
};

interface FakePlaceSearchOptions {
  readonly addresses?: readonly AddressSuggestion[];
  readonly airports?: readonly Airport[];
}

/** A place search with fixed answers, recording what was searched. */
export function createFakePlaceSearch(options: FakePlaceSearchOptions = {}) {
  const searchedQueries: string[] = [];
  const placeSearch: PlaceSearch = {
    searchAddresses: ({ query }) => {
      searchedQueries.push(query);
      return Promise.resolve({ ok: true, value: options.addresses ?? [] });
    },
    loadAirports: () => Promise.resolve(options.airports ?? [LISBON_AIRPORT, PORTO_AIRPORT]),
  };
  return { placeSearch, searchedQueries };
}
