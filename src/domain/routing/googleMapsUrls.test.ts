import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsPlaceUrl,
  doesGoogleMapsUrlMatchCoordinates,
  parseGoogleMapsPlaceUrl,
} from './googleMapsUrls';
import { buildAddressQuery } from './placeSearch';
import { buildGoogleMapsDirectionsUrl } from './routeUrls';

const accommodation = { latitude: 38.716677, longitude: -9.138248 };
const accommodationUrl = 'https://www.google.com/maps/search/?api=1&query=38.716677,-9.138248';

describe('Google Maps place URLs', () => {
  it('builds the exact URL the prompt asks for', () => {
    expect(buildGoogleMapsPlaceUrl(accommodation)).toBe(accommodationUrl);
    expect(buildGoogleMapsPlaceUrl({ latitude: 38.7, longitude: -9.1 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=38.700000,-9.100000',
    );
  });

  it('reads the coordinates back', () => {
    expect(parseGoogleMapsPlaceUrl(accommodationUrl)).toEqual(accommodation);
    expect(parseGoogleMapsPlaceUrl('https://maps.app.goo.gl/abc')).toBeUndefined();
  });

  it('matches a URL against coordinates', () => {
    expect(doesGoogleMapsUrlMatchCoordinates(accommodationUrl, accommodation)).toBe(true);
    expect(
      doesGoogleMapsUrlMatchCoordinates(accommodationUrl, {
        latitude: 38.7167,
        longitude: -9.138248,
      }),
    ).toBe(false);
    expect(doesGoogleMapsUrlMatchCoordinates('not a url', accommodation)).toBe(false);
  });
});

describe('directions to the accommodation', () => {
  it('adds the destination to an address that does not name it', () => {
    expect(buildAddressQuery('Csengery u. 11', 'Budapest')).toBe('Csengery u. 11, Budapest');
    expect(buildAddressQuery('Rua Martim Vaz 80, Lisboa', 'Lisboa')).toBe(
      'Rua Martim Vaz 80, Lisboa',
    );
  });

  it('opens directions from where the traveller is', () => {
    expect(buildGoogleMapsDirectionsUrl('Rua Martim Vaz 80, Lisboa')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Rua%20Martim%20Vaz%2080%2C%20Lisboa',
    );
    expect(buildGoogleMapsDirectionsUrl('Torre de Belém, Lisboa', 'walking')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Torre%20de%20Bel%C3%A9m%2C%20Lisboa&travelmode=walking',
    );
  });
});
