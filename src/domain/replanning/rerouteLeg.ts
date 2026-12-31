import { calculateStraightLineMeters, estimateWalkingMinutes } from '../routing';
import type { Coordinates } from '../trip';
import { MAX_WALK_MINUTES } from './joinLegs';
import type { Leg } from './rescheduleDay';

/** Where a leg starts and ends. */
export interface LegPath {
  readonly from: Coordinates;
  readonly to: Coordinates;
}

/** The plan's minutes on foot (which know about slopes), plus what the new path adds or saves. */
function estimateWalk(planned: Leg, walking: { readonly before: number; readonly after: number }) {
  return Math.max(walking.after, planned.minutes + walking.after - walking.before);
}

/**
 * A ride in proportion to the distance, but no longer than walking it. A
 * shorter one saves nothing: waiting and changing lines do not shrink.
 */
function estimateRide(planned: Leg, before: LegPath, after: LegPath): number {
  const metersBefore = calculateStraightLineMeters(before.from, before.to);
  const metersAfter = calculateStraightLineMeters(after.from, after.to);
  const proportionalMinutes =
    metersBefore === 0 ? Infinity : Math.ceil((planned.minutes * metersAfter) / metersBefore);
  const walkingMinutes = estimateWalkingMinutes(after.from, after.to);
  return Math.max(planned.minutes, Math.min(proportionalMinutes, walkingMinutes));
}

/**
 * The leg once one of its ends is another restaurant than the plan's. A walk
 * gets longer or shorter; a ride keeps its mode unless only the new path is
 * short enough to walk. The travellers' car is always driven: walking would
 * leave it behind for the next leg.
 */
export function rerouteLeg(planned: Leg, before: LegPath, after: LegPath): Leg {
  const walking = {
    before: estimateWalkingMinutes(before.from, before.to),
    after: estimateWalkingMinutes(after.from, after.to),
  };
  if (planned.mode === 'none') {
    return walking.after === 0 ? planned : { mode: 'walk', minutes: walking.after };
  }
  if (planned.mode === 'walk') {
    return { mode: 'walk', minutes: estimateWalk(planned, walking) };
  }
  const isNowWalkable =
    planned.mode !== 'car' &&
    walking.after <= MAX_WALK_MINUTES &&
    walking.before > MAX_WALK_MINUTES;
  return isNowWalkable
    ? { mode: 'walk', minutes: walking.after }
    : { mode: planned.mode, minutes: estimateRide(planned, before, after) };
}
