import type { Result } from '../../shared/lib';
import type { Coordinates } from '../trip';

/** An airport with scheduled passenger flights, from the list bundled with the app. */
export interface Airport {
  readonly iataCode: string;
  readonly name: string;
  /** In Spanish when the city has its own Spanish name ("Praga"). */
  readonly city: string;
  /** ISO 3166-1 alpha-2 code. */
  readonly countryCode: string;
  readonly coordinates: Coordinates;
  /** Other names to find it by: the city in English, local names, nicknames. */
  readonly otherNames: string;
}

/** A place the address search found for what the traveller is typing. */
export interface AddressSuggestion {
  /** The address as it is saved with the trip and given to the AI. */
  readonly address: string;
  /** The first line of the suggestion: a name or a street and number. */
  readonly title: string;
  /** The second line: the area, city and country. */
  readonly detail: string;
  readonly coordinates: Coordinates;
}

/** Why the address search found nothing: no connection, or the service failed. */
export type AddressSearchFailure = 'offline' | 'unavailable';

/**
 * Finding places as the traveller types. Addresses come from an online
 * service; airports come from a list bundled with the app, so they also work
 * offline.
 */
export interface PlaceSearch {
  searchAddresses(params: {
    readonly query: string;
    readonly signal?: AbortSignal | undefined;
  }): Promise<AddressSuggestionsResult>;
  loadAirports(): Promise<readonly Airport[]>;
}

export type AddressSuggestionsResult = Result<readonly AddressSuggestion[], AddressSearchFailure>;
