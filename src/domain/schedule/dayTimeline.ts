import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from './timeOfDay';

/** The timing fields of an itinerary stop that the timeline needs. */
export interface TimedStopInput {
  readonly startTime: number;
  readonly durationMinutes: number;
  readonly transferMinutes: number;
}

export interface TimelineEntry<Stop extends TimedStopInput> {
  readonly stop: Stop;
  /** Minutes since the midnight that starts the stop's day; ≥ 1440 after midnight. */
  readonly startMinutes: number;
  readonly endMinutes: number;
  /** Earliest start allowed by the previous stop plus its transfer, if there is one. */
  readonly earliestStartMinutes: number | undefined;
}

// A late night out ending at 01:30 still belongs to the day it started on.
// Only times before this hour can roll over to the next calendar day.
const LATEST_AFTER_MIDNIGHT_HOUR = 6;
export const LATEST_AFTER_MIDNIGHT_MINUTES = LATEST_AFTER_MIDNIGHT_HOUR * MINUTES_PER_HOUR;

function hasRolledPastMidnight(startTime: number, previousStartMinutes: number): boolean {
  return startTime < previousStartMinutes && startTime < LATEST_AFTER_MIDNIGHT_MINUTES;
}

/**
 * Places the stops of one day on a continuous minute axis, so that a stop at
 * 00:35 after one at 23:55 counts as later, not earlier.
 */
export function buildDayTimeline<Stop extends TimedStopInput>(
  stopsInOrder: readonly Stop[],
): TimelineEntry<Stop>[] {
  const timeline: TimelineEntry<Stop>[] = [];
  let dayOffsetMinutes = 0;
  for (const stop of stopsInOrder) {
    const previous = timeline.at(-1);
    if (
      previous !== undefined &&
      dayOffsetMinutes === 0 &&
      hasRolledPastMidnight(stop.startTime, previous.startMinutes)
    ) {
      dayOffsetMinutes = MINUTES_PER_DAY;
    }
    const startMinutes = stop.startTime + dayOffsetMinutes;
    timeline.push({
      stop,
      startMinutes,
      endMinutes: startMinutes + stop.durationMinutes,
      earliestStartMinutes:
        previous === undefined ? undefined : previous.endMinutes + previous.stop.transferMinutes,
    });
  }
  return timeline;
}
