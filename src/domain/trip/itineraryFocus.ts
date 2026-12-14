import {
  getMinutesSinceTripStart,
  getStopId,
  listStopTimesSinceTripStart,
  type StopTimesSinceTripStart,
} from './itineraryQueries';
import type { ItineraryStop, Trip } from './trip';
import { canTickOffStop, type StopVisitTimes } from './visitedStops';

/** Where the travellers are in the itinerary: the stop they are at, or the one they go to next. */
export interface ItineraryFocus {
  readonly stop: ItineraryStop;
  /** Whether the travellers are at `stop` rather than still on their way to it. */
  readonly isUnderWay: boolean;
  /** The stop after `stop` in the trip, on whatever day; `undefined` after the last one. */
  readonly followingStop: ItineraryStop | undefined;
  /**
   * How late the travellers reach the stop they go to next (`followingStop`
   * once `stop` is under way, otherwise `stop`) if they carry on now: they
   * finish `stop` first, and arrive after the leg. Negative when early;
   * `undefined` when that stop is on another day or there is none.
   */
  readonly minutesLate: number | undefined;
}

/** The first stop that has not ended yet: where the clock alone puts the travellers. */
function findIndexByClock(entries: readonly StopTimesSinceTripStart[], nowMinutes: number) {
  return entries.findIndex((entry) => entry.endMinutes > nowMinutes);
}

/** The last stop ticked off and the stop the ticks put the travellers at (-1 when none is left). */
interface TicksPosition {
  readonly lastTickedIndex: number;
  readonly focusIndex: number;
}

/**
 * Where the ticks put the travellers: the first stop after the last one ticked
 * off, passing over the stops that cannot be ticked once their time is over
 * (nobody ticks off the accommodation). Ticks on days after `lastDayNumber`
 * are ignored, so one tapped by mistake on a later day does not jump there.
 */
function findTicksPosition(params: {
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly visitedStopIds: ReadonlySet<string>;
  readonly lastDayNumber: number;
  readonly nowMinutes: number;
}): TicksPosition | undefined {
  const { entries, nowMinutes } = params;
  const lastTickedIndex = entries.findLastIndex(
    (entry) =>
      entry.stop.dayNumber <= params.lastDayNumber &&
      params.visitedStopIds.has(getStopId(entry.stop)),
  );
  if (lastTickedIndex === -1) {
    return undefined;
  }
  const focusIndex = entries.findIndex(
    (entry, index) =>
      index > lastTickedIndex && (canTickOffStop(entry.stop) || entry.endMinutes > nowMinutes),
  );
  return { lastTickedIndex, focusIndex };
}

/**
 * Whether the ticks decide where the travellers are. They win however far
 * behind the clock they are: running late without telling the app is normal,
 * and a forgotten tick costs one tap to fix. Only a new day starts again from
 * the clock, so yesterday's forgotten ticks do not hold the travellers back.
 */
function doTicksLead(params: {
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly clockIndex: number;
  readonly ticks: TicksPosition;
}): boolean {
  const { entries, clockIndex, ticks } = params;
  // Every stop ticked off: nothing is left, whatever the clock says.
  if (ticks.focusIndex === -1 || ticks.focusIndex >= clockIndex) {
    return true;
  }
  return entries[ticks.focusIndex]?.stop.dayNumber === entries[clockIndex]?.stop.dayNumber;
}

/**
 * When the travellers reach the stop the ticks put them at: ticking a stop
 * off is leaving it, so they arrive after the legs from it. `undefined` when
 * the tick has no time (ticks from before times were kept).
 */
function estimateArrivalAfterTick(params: {
  readonly trip: Trip;
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly ticks: TicksPosition;
  readonly visitTimes: StopVisitTimes;
}): number | undefined {
  const { entries, ticks } = params;
  const lastTicked = entries[ticks.lastTickedIndex];
  const visitedAt =
    lastTicked === undefined ? undefined : params.visitTimes[getStopId(lastTicked.stop)];
  const visitedAtDate = visitedAt === undefined ? undefined : new Date(visitedAt);
  if (visitedAtDate === undefined || Number.isNaN(visitedAtDate.getTime())) {
    return undefined;
  }
  return entries
    .slice(ticks.lastTickedIndex, ticks.focusIndex)
    .reduce(
      (minutes, entry) => minutes + entry.stop.transferToNext.minutes,
      getMinutesSinceTripStart(params.trip, visitedAtDate),
    );
}

/**
 * The stop the travellers are at or heading to, by the destination's clock and
 * the stops this person ticked off (see {@link doTicksLead}). When the last
 * tick has a time, the travellers reach the next stop after its leg, which
 * may be long after its planned start: until then they are on their way.
 * `undefined` once every stop is over or ticked.
 */
export function getItineraryFocus(params: {
  readonly trip: Trip;
  readonly now: Date;
  readonly visitedStopIds: readonly string[];
  readonly visitTimes?: StopVisitTimes | undefined;
}): ItineraryFocus | undefined {
  const { trip } = params;
  const entries = listStopTimesSinceTripStart(trip);
  const nowMinutes = getMinutesSinceTripStart(trip, params.now);
  const clockIndex = findIndexByClock(entries, nowMinutes);
  const clockEntry = entries[clockIndex];
  if (clockEntry === undefined) {
    return undefined;
  }
  const ticks = findTicksPosition({
    entries,
    visitedStopIds: new Set(params.visitedStopIds),
    lastDayNumber: clockEntry.stop.dayNumber,
    nowMinutes,
  });
  if (ticks === undefined || !doTicksLead({ entries, clockIndex, ticks })) {
    return describeFocus({
      entries,
      focusIndex: clockIndex,
      nowMinutes,
      arrivalMinutes: undefined,
    });
  }
  const arrivalMinutes = estimateArrivalAfterTick({
    trip,
    entries,
    ticks,
    visitTimes: params.visitTimes ?? {},
  });
  return describeFocus({ entries, focusIndex: ticks.focusIndex, nowMinutes, arrivalMinutes });
}

function describeFocus(params: {
  readonly entries: readonly StopTimesSinceTripStart[];
  readonly focusIndex: number;
  readonly nowMinutes: number;
  /** When the travellers reach the focus, if the ticks tell. */
  readonly arrivalMinutes: number | undefined;
}): ItineraryFocus | undefined {
  const { entries, focusIndex, nowMinutes, arrivalMinutes } = params;
  const focus = entries[focusIndex];
  if (focus === undefined) {
    return undefined;
  }
  // Early, they still wait for its time (opening, booking); late, they start on arrival.
  const startMinutes = Math.max(focus.startMinutes, arrivalMinutes ?? focus.startMinutes);
  const isUnderWay = startMinutes <= nowMinutes;
  const following = entries[focusIndex + 1];
  return {
    stop: focus.stop,
    isUnderWay,
    followingStop: following?.stop,
    minutesLate: isUnderWay
      ? estimateLatenessAfter({ focus, following, startMinutes, nowMinutes })
      : (arrivalMinutes ?? estimateArrivalFromNow(entries, focusIndex, nowMinutes)) -
        focus.startMinutes,
  };
}

/** Leaving the stop before `focus` now, when the travellers reach `focus`. */
function estimateArrivalFromNow(
  entries: readonly StopTimesSinceTripStart[],
  focusIndex: number,
  nowMinutes: number,
): number {
  const before = entries[focusIndex - 1];
  const focus = entries[focusIndex];
  const isSameDay = before !== undefined && before.stop.date === focus?.stop.date;
  return nowMinutes + (isSameDay ? before.stop.transferToNext.minutes : 0);
}

/** How late they reach `following` after finishing `focus`, begun at `startMinutes`. */
function estimateLatenessAfter(params: {
  readonly focus: StopTimesSinceTripStart;
  readonly following: StopTimesSinceTripStart | undefined;
  readonly startMinutes: number;
  readonly nowMinutes: number;
}): number | undefined {
  const { focus, following } = params;
  if (following === undefined || following.stop.date !== focus.stop.date) {
    return undefined;
  }
  const durationMinutes = focus.endMinutes - focus.startMinutes;
  const leaveMinutes = Math.max(params.nowMinutes, params.startMinutes + durationMinutes);
  return leaveMinutes + focus.stop.transferToNext.minutes - following.startMinutes;
}
