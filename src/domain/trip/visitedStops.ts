import { findStopById, getStopId } from './itineraryQueries';
import type { ItineraryStop, Trip } from './trip';

/** Visits and meals can be ticked off; arrivals, departures and the accommodation cannot. */
export function canTickOffStop(stop: Pick<ItineraryStop, 'kind'>): boolean {
  return stop.kind === 'activity' || stop.kind === 'meal';
}

/**
 * The stops that change when one is ticked off or back, in visiting order.
 * The day is followed in order: ticking a stop off also ticks off the earlier
 * ones of that day, and unticking it also unticks the later ones. Unknown or
 * non-tickable stops change nothing.
 */
export function listStopsChangedByVisit(params: {
  readonly trip: Trip;
  readonly stopId: string;
  readonly isVisited: boolean;
}): string[] {
  const { trip, stopId, isVisited } = params;
  const target = findStopById(trip, stopId);
  if (target === undefined || !canTickOffStop(target)) {
    return [];
  }
  return trip.itinerary
    .filter((stop) => stop.dayNumber === target.dayNumber && canTickOffStop(stop))
    .filter((stop) => (isVisited ? stop.order <= target.order : stop.order >= target.order))
    .sort((first, second) => first.order - second.order)
    .map(getStopId);
}

/** The visited stops after ticking `stopIds` off (or back), keeping the order they were ticked in. */
export function applyStopVisitChange(
  visitedStopIds: readonly string[],
  change: { readonly stopIds: readonly string[]; readonly isVisited: boolean },
): string[] {
  const changedIds = new Set(change.stopIds);
  const unchanged = visitedStopIds.filter((stopId) => !changedIds.has(stopId));
  return change.isVisited ? [...unchanged, ...change.stopIds] : unchanged;
}

/**
 * When each stop was ticked off, by stop id (ISO timestamps). Ticking a stop
 * off means leaving it: the time says when the travellers set off for the
 * next one. Stops ticked before times were kept have none.
 */
export type StopVisitTimes = Readonly<Record<string, string>>;

/**
 * The visit times after ticking `stopIds` off at `visitedAt` (all of them get
 * that time; only the latest stop of a day is ever read) or back (their times
 * go). Without `visitedAt`, ticking off records no time.
 */
export function applyStopVisitTimeChange(
  visitTimes: StopVisitTimes,
  change: {
    readonly stopIds: readonly string[];
    readonly isVisited: boolean;
    readonly visitedAt?: string | undefined;
  },
): Record<string, string> {
  const changedIds = new Set(change.stopIds);
  const unchanged = Object.entries(visitTimes).filter(([stopId]) => !changedIds.has(stopId));
  const { visitedAt } = change;
  const added =
    change.isVisited && visitedAt !== undefined
      ? change.stopIds.map((stopId) => [stopId, visitedAt] as const)
      : [];
  return Object.fromEntries([...unchanged, ...added]);
}
