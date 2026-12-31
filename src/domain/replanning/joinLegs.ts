import { calculateStraightLineMeters, estimateWalkingMinutes } from '../routing';
import type { Coordinates } from '../trip';
import type { Leg } from './rescheduleDay';

/** Up to this long, the joined leg is walked whatever the legs it replaces (the prompt's rule). */
export const MAX_WALK_MINUTES = 20;
/** However near it is: getting to the car and parking it again. */
const MIN_DRIVE_MINUTES = 10;
// Absorbs floating-point noise before rounding up, so 25.0000001 stays 25.
const ROUNDING_TOLERANCE = 1e-6;

function sumMinutes(legs: readonly Leg[]): number {
  return legs.reduce((total, leg) => total + leg.minutes, 0);
}

function findLongestLeg(legs: readonly Leg[]): Leg {
  return legs.reduce((longest, leg) => (leg.minutes > longest.minutes ? leg : longest));
}

/** The direct distance as a share of the one through every point; `undefined` without it. */
function getDirectShare(points: readonly Coordinates[]): number | undefined {
  const [from, to] = [points[0], points.at(-1)];
  if (from === undefined || to === undefined) {
    return undefined;
  }
  const metersThroughAll = points.slice(1).reduce((total, point, index) => {
    const previous = points[index];
    return previous === undefined ? total : total + calculateStraightLineMeters(previous, point);
  }, 0);
  return metersThroughAll === 0
    ? undefined
    : calculateStraightLineMeters(from, to) / metersThroughAll;
}

/**
 * The single leg that replaces consecutive `legs` once the stops between them
 * are left out. `path` has where each leg starts and the last one ends. The
 * legs' total time is shared out by distance: going straight past a stop on
 * the way saves nothing, dropping a detour does. It is never longer than
 * the legs together, and exactly that when a position is unknown. If any of
 * them was by the travellers' car, so is the joined one: the car goes with them.
 */
export function joinLegs(
  legs: readonly [Leg, ...Leg[]],
  path: readonly (Coordinates | undefined)[],
): Leg {
  const totalMinutes = sumMinutes(legs);
  const longestLeg = findLongestLeg(legs);
  const hasCar = legs.some((leg) => leg.mode === 'car');
  const points = path.filter((point) => point !== undefined);
  const directShare = points.length === path.length ? getDirectShare(points) : undefined;
  const [from, to] = [points[0], points.at(-1)];
  if (directShare === undefined || from === undefined || to === undefined) {
    return { mode: hasCar ? 'car' : longestLeg.mode, minutes: totalMinutes };
  }
  const sharedMinutes = Math.ceil(totalMinutes * directShare - ROUNDING_TOLERANCE);
  if (hasCar) {
    const minutes = Math.min(totalMinutes, Math.max(sharedMinutes, MIN_DRIVE_MINUTES));
    return { mode: 'car', minutes };
  }
  const walkingMinutes = estimateWalkingMinutes(from, to);
  const isAllOnFoot = legs.every((leg) => leg.mode === 'walk');
  if (isAllOnFoot || walkingMinutes <= MAX_WALK_MINUTES) {
    const minutes = Math.min(totalMinutes, Math.max(sharedMinutes, walkingMinutes));
    return { mode: longestLeg.mode === 'none' ? 'none' : 'walk', minutes };
  }
  // Waiting and changing lines do not shrink with the distance.
  return { mode: longestLeg.mode, minutes: Math.max(sharedMinutes, longestLeg.minutes) };
}
