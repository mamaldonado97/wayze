import type { Coordinates, Terrain } from '../trip';

const EARTH_RADIUS_METERS = 6_371_000;
const DEGREES_TO_RADIANS = Math.PI / 180;
/** Streets are never straight: the v3 prompt's rule of thumb for the real walking distance. */
export const STREET_DETOUR_FACTOR = 1.35;
const DISTANCE_ROUNDING_METERS = 10;

/** Great-circle distance between two points (haversine). */
export function calculateStraightLineMeters(from: Coordinates, to: Coordinates): number {
  const latitudeDelta = (to.latitude - from.latitude) * DEGREES_TO_RADIANS;
  const longitudeDelta = (to.longitude - from.longitude) * DEGREES_TO_RADIANS;
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(from.latitude * DEGREES_TO_RADIANS) *
      Math.cos(to.latitude * DEGREES_TO_RADIANS) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

/**
 * Estimated distance of a transfer: straight line times {@link STREET_DETOUR_FACTOR},
 * rounded to 10 m. It ignores slopes and the real route, so it is only a guide.
 */
export function estimateTransferDistanceMeters(from: Coordinates, to: Coordinates): number {
  const meters = calculateStraightLineMeters(from, to) * STREET_DETOUR_FACTOR;
  return Math.round(meters / DISTANCE_ROUNDING_METERS) * DISTANCE_ROUNDING_METERS;
}

/** An unhurried walking pace, the one the trip prompt assumes. */
export const WALKING_SPEED_KMH = 4.5;
const METERS_PER_KILOMETER = 1000;
const MINUTES_PER_HOUR = 60;

/** Slopes and steps (Lisbon, Porto): the prompt's rule adds this much to every walk. */
export const HILLY_WALK_FACTOR = 1.25;

const WALK_FACTOR_BY_TERRAIN: Readonly<Record<Terrain, number>> = {
  flat: 1,
  hilly: HILLY_WALK_FACTOR,
};

/**
 * Minutes to walk between two points, by the same rule as the prompt:
 * {@link estimateTransferDistanceMeters} at {@link WALKING_SPEED_KMH}, and
 * {@link HILLY_WALK_FACTOR} more on hilly terrain. An estimate, not a real route time.
 */
export function estimateWalkingMinutes(
  from: Coordinates,
  to: Coordinates,
  terrain: Terrain = 'flat',
): number {
  const kilometers =
    (calculateStraightLineMeters(from, to) * STREET_DETOUR_FACTOR) / METERS_PER_KILOMETER;
  return Math.round(
    (kilometers / WALKING_SPEED_KMH) * MINUTES_PER_HOUR * WALK_FACTOR_BY_TERRAIN[terrain],
  );
}
