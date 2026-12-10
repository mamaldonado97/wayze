// Public API of infrastructure/places. Other modules may only import from this file.
import type { PlaceSearch } from '../../domain/places';
import { loadAirportCatalog } from './airportCatalog';
import { createPhotonAddressSearch } from './photonAddressSearch';

export { readAirportCatalog } from './airportCatalog';
export { readPhotonAnswer } from './photonAddressSearch';

/** Addresses from Photon (online) and airports from the list bundled with the app. */
export function createPlaceSearch(): PlaceSearch {
  return {
    searchAddresses: createPhotonAddressSearch({
      fetchFunction: (input, init) => fetch(input, init),
      isOnline: () => navigator.onLine,
    }),
    loadAirports: loadAirportCatalog,
  };
}
