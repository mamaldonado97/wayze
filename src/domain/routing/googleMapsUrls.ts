import type { Coordinates } from '../trip';

const GOOGLE_MAPS_SEARCH_BASE_URL = 'https://www.google.com/maps/search/?api=1&query=';
const COORDINATE_DECIMALS = 6;
// Half of the last printed decimal: closer coordinates print identically.
const COORDINATE_TOLERANCE = 0.5 * 10 ** -COORDINATE_DECIMALS;
const PLACE_URL_PATTERN =
  /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/;

/** A point as Google Maps searches for it: `"latitude,longitude"`. */
export function buildCoordinatesQuery(coordinates: Coordinates): string {
  const latitude = coordinates.latitude.toFixed(COORDINATE_DECIMALS);
  const longitude = coordinates.longitude.toFixed(COORDINATE_DECIMALS);
  return `${latitude},${longitude}`;
}

/** Google Maps search URL for a point, in the exact form the v3 prompt asks for. */
export function buildGoogleMapsPlaceUrl(coordinates: Coordinates): string {
  return `${GOOGLE_MAPS_SEARCH_BASE_URL}${buildCoordinatesQuery(coordinates)}`;
}

/** Extracts the coordinates of a Google Maps search URL, or `undefined` if it has another shape. */
export function parseGoogleMapsPlaceUrl(url: string): Coordinates | undefined {
  const match = PLACE_URL_PATTERN.exec(url);
  if (match === null) {
    return undefined;
  }
  const [, latitudeText = '', longitudeText = ''] = match;
  return { latitude: Number(latitudeText), longitude: Number(longitudeText) };
}

/** Whether a Google Maps search URL points at the given coordinates. */
export function doesGoogleMapsUrlMatchCoordinates(url: string, coordinates: Coordinates): boolean {
  const urlCoordinates = parseGoogleMapsPlaceUrl(url);
  if (urlCoordinates === undefined) {
    return false;
  }
  return (
    Math.abs(urlCoordinates.latitude - coordinates.latitude) < COORDINATE_TOLERANCE &&
    Math.abs(urlCoordinates.longitude - coordinates.longitude) < COORDINATE_TOLERANCE
  );
}
