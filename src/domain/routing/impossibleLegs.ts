import type { Coordinates, Terrain, TransferMode } from '../trip';
import { calculateStraightLineMeters, estimateWalkingMinutes } from './walkingDistance';

/** A leg as the plan has it. */
export interface PlannedLeg {
  readonly mode: TransferMode;
  readonly minutes: number;
}

const METERS_PER_KILOMETER = 1000;
const MINUTES_PER_HOUR = 60;

/** Nobody walks straight through a city this fast, so a faster walk is a mistake. */
const IMPOSSIBLE_WALK_KMH = 12;
/** Below this difference, it may be how big a place is or how roughly it is located. */
const MIN_WALK_ERROR_MINUTES = 5;
const BRISK_WALK_KMH = 6;

/** A longer walk than this is not what the plan meant: the positions must be wrong. */
const MAX_BELIEVABLE_WALK_MINUTES = 60;

const MAX_RIDE_KMH = 150;
const MAX_TRAIN_KMH = 350;
/** Rounding and roughly located places never make a ride impossible. */
const RIDE_TOLERANCE_MINUTES = 5;

function getMinutesAt(speedKmh: number, meters: number): number {
  return (meters / METERS_PER_KILOMETER / speedKmh) * MINUTES_PER_HOUR;
}

function isOnFoot(leg: PlannedLeg): boolean {
  return leg.mode === 'walk' || leg.mode === 'none';
}

function isImpossibleWalk(leg: PlannedLeg, meters: number): boolean {
  return (
    leg.minutes < getMinutesAt(IMPOSSIBLE_WALK_KMH, meters) &&
    getMinutesAt(BRISK_WALK_KMH, meters) - leg.minutes >= MIN_WALK_ERROR_MINUTES
  );
}

/**
 * The walk with the minutes it really takes, when the plan's are impossible
 * (a minute for a kilometre). `undefined` when they are believable, when it
 * is a ride, or when the distance itself is not.
 */
export function correctImpossibleWalk(
  leg: PlannedLeg,
  from: Coordinates,
  to: Coordinates,
): PlannedLeg | undefined {
  const minutes = estimateWalkingMinutes(from, to);
  return isOnFoot(leg) &&
    minutes <= MAX_BELIEVABLE_WALK_MINUTES &&
    isImpossibleWalk(leg, calculateStraightLineMeters(from, to))
    ? { mode: 'walk', minutes }
    : undefined;
}

/**
 * The minutes a walk takes by the prompt's own rule (slopes included), when
 * the plan's are fewer by {@link MIN_WALK_ERROR_MINUTES} or more: below that it
 * may be how big a place is. `undefined` when the plan's minutes are enough,
 * when it is a ride, or when the distance itself is not believable.
 */
export function estimateShortWalkMinutes(params: {
  readonly leg: PlannedLeg;
  readonly from: Coordinates;
  readonly to: Coordinates;
  readonly terrain: Terrain;
}): number | undefined {
  const { leg } = params;
  const minutes = estimateWalkingMinutes(params.from, params.to, params.terrain);
  return isOnFoot(leg) &&
    minutes <= MAX_BELIEVABLE_WALK_MINUTES &&
    minutes - leg.minutes >= MIN_WALK_ERROR_MINUTES
    ? minutes
    : undefined;
}

/**
 * Whether no one could cover the distance in the plan's time, which means
 * that one of the ends is in the wrong place (another city with the same name, say).
 */
export function isImpossibleLeg(leg: PlannedLeg, from: Coordinates, to: Coordinates): boolean {
  const meters = calculateStraightLineMeters(from, to);
  if (isOnFoot(leg)) {
    return (
      estimateWalkingMinutes(from, to) > MAX_BELIEVABLE_WALK_MINUTES &&
      isImpossibleWalk(leg, meters)
    );
  }
  const maxSpeed = leg.mode === 'train' ? MAX_TRAIN_KMH : MAX_RIDE_KMH;
  return leg.minutes + RIDE_TOLERANCE_MINUTES < getMinutesAt(maxSpeed, meters);
}
