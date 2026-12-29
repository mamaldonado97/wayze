import { MINUTES_PER_DAY } from '../schedule';
import type { ItineraryFocus } from './itineraryFocus';
import { getMinutesUntilStopToday } from './itineraryQueries';
import type { ItineraryStop, Trip } from './trip';

/**
 * The stop the travellers go to next: while they are at one, the one after
 * it. On the last stop of the trip, that same stop.
 */
export function getStopToHeadTo(focus: ItineraryFocus): ItineraryStop {
  return (focus.isUnderWay ? focus.followingStop : undefined) ?? focus.stop;
}

/** The stop before `stop` on the same day, whose transfer is the leg that reaches it. */
export function findStopBefore(trip: Trip, stop: ItineraryStop): ItineraryStop | undefined {
  const dayStops = trip.itinerary.filter((candidate) => candidate.date === stop.date);
  const index = dayStops.indexOf(stop);
  return index > 0 ? dayStops[index - 1] : undefined;
}

/** When to set off for a stop, and how long the way there takes. */
export interface Departure {
  readonly legMinutes: number;
  /** Minutes of the day; `undefined` once that time is past: leave now. */
  readonly leaveTime: number | undefined;
}

/**
 * When to set off for `stop` so as to arrive on time, by the leg the plan
 * takes to it. `undefined` when the stop is not today or there is no leg.
 */
export function getDeparture(trip: Trip, stop: ItineraryStop, now: Date): Departure | undefined {
  const legMinutes = findStopBefore(trip, stop)?.transferToNext.minutes ?? 0;
  const minutesUntilStop = getMinutesUntilStopToday(trip, stop, now);
  if (legMinutes <= 0 || minutesUntilStop === undefined) {
    return undefined;
  }
  // The evening before for a stop just after midnight.
  const leaveTime = (stop.startTime - legMinutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return { legMinutes, leaveTime: minutesUntilStop > legMinutes ? leaveTime : undefined };
}
