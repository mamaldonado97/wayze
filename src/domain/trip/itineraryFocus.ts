import {
  getMinutesSinceTripStart,
  getStopId,
  listStopTimesSinceTripStart,
  type StopTimesSinceTripStart,
} from './itineraryQueries';
import type { ItineraryStop, Trip } from './trip';
import { canTickOffStop } from './visitedStops';

/** Where the travellers are in the itinerary: the stop they are at, or the one they go to next. */
export interface ItineraryFocus {
  readonly stop: ItineraryStop;
  /** Whether `stop` has started (the travellers are at it) rather than still to come. */
  readonly isUnderWay: boolean;
  /** The stop after `stop` in the trip, on whatever day; `undefined` after the last one. */
  readonly followingStop: ItineraryStop | undefined;
}

/** The first stop that has not ended yet: where the clock alone puts the travellers. */
function findIndexByClock(entries: readonly StopTimesSinceTripStart[], nowMinutes: number) {
  return entries.findIndex((entry) => entry.endMinutes > nowMinutes);
}

/**
 * Where the ticks put the travellers: the first stop after the last one ticked
 * off, passing over the stops that cannot be ticked once their time is over
 * (nobody ticks off the accommodation). Ticks on days after `lastDayNumber`
 * are ignored, so one tapped by mistake on a later day does not jump there.
 */
function findIndexByTicks(params: {
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly visitedStopIds: ReadonlySet<string>;
  readonly lastDayNumber: number;
  readonly nowMinutes: number;
}): number | undefined {
  const { entries, nowMinutes } = params;
  const lastTickedIndex = entries.findLastIndex(
    (entry) =>
      entry.stop.dayNumber <= params.lastDayNumber &&
      params.visitedStopIds.has(getStopId(entry.stop)),
  );
  if (lastTickedIndex === -1) {
    return undefined;
  }
  return entries.findIndex(
    (entry, index) =>
      index > lastTickedIndex && (canTickOffStop(entry.stop) || entry.endMinutes > nowMinutes),
  );
}

/**
 * The stop the travellers are at or heading to, by the destination's clock and
 * the stops this person ticked off. The ticks win when they say the
 * travellers are ahead, and also when they are behind by no more than one
 * stop (running late, still at it). Further behind, a tick was most likely
 * forgotten, and the clock wins. `undefined` once every stop is over or ticked.
 */
export function getItineraryFocus(params: {
  readonly trip: Trip;
  readonly now: Date;
  readonly visitedStopIds: readonly string[];
}): ItineraryFocus | undefined {
  const { trip } = params;
  const entries = listStopTimesSinceTripStart(trip);
  const nowMinutes = getMinutesSinceTripStart(trip, params.now);
  const clockIndex = findIndexByClock(entries, nowMinutes);
  const clockEntry = entries[clockIndex];
  if (clockEntry === undefined) {
    return undefined;
  }
  const ticksIndex = findIndexByTicks({
    entries,
    visitedStopIds: new Set(params.visitedStopIds),
    lastDayNumber: clockEntry.stop.dayNumber,
    nowMinutes,
  });
  const focusIndex = chooseFocusIndex({ entries, clockIndex, ticksIndex, nowMinutes });
  const focusEntry = entries[focusIndex];
  if (focusEntry === undefined) {
    return undefined;
  }
  return {
    stop: focusEntry.stop,
    isUnderWay: focusEntry.startMinutes <= nowMinutes,
    followingStop: entries[focusIndex + 1]?.stop,
  };
}

function chooseFocusIndex(params: {
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly clockIndex: number;
  readonly ticksIndex: number | undefined;
  readonly nowMinutes: number;
}): number {
  const { entries, clockIndex, ticksIndex, nowMinutes } = params;
  if (ticksIndex === undefined) {
    return clockIndex;
  }
  // Every stop ticked off: nothing is left, whatever the clock says.
  if (ticksIndex === -1 || ticksIndex >= clockIndex) {
    return ticksIndex;
  }
  const afterTicked = entries[ticksIndex + 1];
  const isBehindByOneStopAtMost = afterTicked === undefined || afterTicked.endMinutes > nowMinutes;
  return isBehindByOneStopAtMost ? ticksIndex : clockIndex;
}
