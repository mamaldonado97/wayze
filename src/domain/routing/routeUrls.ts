export type RouteTravelMode = 'walking' | 'transit' | 'driving' | 'bicycling';

const GOOGLE_MAPS_DIRECTIONS_BASE_URL = 'https://www.google.com/maps/dir/?api=1';
const WAYPOINT_SEPARATOR = '%7C';
/** A route always has an origin and a destination besides its waypoints. */
const ROUTE_ENDPOINT_COUNT = 2;
const MINIMUM_ROUTE_STOPS = 2;

/**
 * Maps URLs accept up to 9 intermediate waypoints (only 3 if the link opens in
 * a mobile browser instead of the Google Maps app;
 * developers.google.com/maps/documentation/urls).
 */
export const MAXIMUM_WAYPOINTS_PER_ROUTE_URL = 9;
export const MAXIMUM_STOPS_PER_ROUTE_URL = MAXIMUM_WAYPOINTS_PER_ROUTE_URL + ROUTE_ENDPOINT_COUNT;

/** Whether a route through `stopCount` places can be opened as a single Google Maps link. */
export function canBuildGoogleMapsRoute(stopCount: number): boolean {
  return stopCount >= MINIMUM_ROUTE_STOPS && stopCount <= MAXIMUM_STOPS_PER_ROUTE_URL;
}

/**
 * Directions through `placeQueries` in order (see {@link buildPlaceQuery}):
 * the first is the origin, the last the destination. `undefined` when the
 * route has fewer than two places or more than Google Maps accepts.
 */
export function buildGoogleMapsRouteUrl(
  placeQueries: readonly string[],
  travelMode: RouteTravelMode,
): string | undefined {
  const origin = placeQueries.at(0);
  const destination = placeQueries.at(-1);
  if (
    !canBuildGoogleMapsRoute(placeQueries.length) ||
    origin === undefined ||
    destination === undefined
  ) {
    return undefined;
  }
  const waypoints = placeQueries.slice(1, -1).map(encodeURIComponent).join(WAYPOINT_SEPARATOR);
  return [
    GOOGLE_MAPS_DIRECTIONS_BASE_URL,
    `origin=${encodeURIComponent(origin)}`,
    `destination=${encodeURIComponent(destination)}`,
    ...(waypoints === '' ? [] : [`waypoints=${waypoints}`]),
    `travelmode=${travelMode}`,
  ].join('&');
}

/**
 * Directions to one place from wherever the traveller is: without an origin,
 * Google Maps starts from the device's location. Without a travel mode,
 * Google Maps picks one.
 */
export function buildGoogleMapsDirectionsUrl(
  destinationQuery: string,
  travelMode?: RouteTravelMode,
): string {
  const destination = `${GOOGLE_MAPS_DIRECTIONS_BASE_URL}&destination=${encodeURIComponent(destinationQuery)}`;
  return travelMode === undefined ? destination : `${destination}&travelmode=${travelMode}`;
}
