import { parseTimeOfDay } from '../schedule';
import { findPlace, type ItineraryStop, type Trip } from '../trip';
import type { PlannedStop } from './rescheduleDay';

/** What a visit is planned for: arriving after it misses it. */
export interface StopMoment {
  readonly kind: 'sunset' | 'event';
  /** On the day's axis, like the stop's times. */
  readonly time: number;
}

/** How early the plan may arrive at an event: the prompt asks for 10-15 minutes. */
const MAX_EARLY_ARRIVAL_MINUTES = 15;

/** «de 14:00 a 17:00», «hasta las 17:00»: arriving after it starts misses nothing. */
const TIME_WINDOW_PATTERN =
  /\d{1,2}:\d{2}\s*(?:a|hasta|[-–])\s*(?:las\s+)?\d{1,2}:\d{2}|hasta\s+(?:las\s+)?\d{1,2}:\d{2}/gi;

const TIME_PATTERN = /\b\d{1,2}:\d{2}\b/g;

/** The times a text says something starts at. */
function listStartTimes(text: string): number[] {
  return [...text.replace(TIME_WINDOW_PATTERN, ' ').matchAll(TIME_PATTERN)].flatMap(([time]) => {
    const parsed = parseTimeOfDay(time.padStart('00:00'.length, '0'));
    return parsed.ok ? [parsed.value] : [];
  });
}

/** The event the stop is planned for, told by the time written in the day's events or in the stop. */
function findEventTime(
  stop: ItineraryStop,
  params: { readonly plannedStart: number; readonly dayEvents: string | undefined },
): number | undefined {
  return [params.dayEvents, stop.title, stop.notes]
    .flatMap((text) => listStartTimes(text ?? ''))
    .find(
      (time) =>
        time >= params.plannedStart && time <= params.plannedStart + MAX_EARLY_ARRIVAL_MINUTES,
    );
}

/**
 * The sunset or the event a visit is planned for, if the plan arrives in time
 * for it. A place that just opens at that time is no event: it can be visited later.
 */
export function findStopMoment(
  trip: Trip,
  stop: ItineraryStop,
  planned: Pick<PlannedStop, 'plannedStart' | 'openingIntervals'>,
): StopMoment | undefined {
  if (stop.kind !== 'activity') {
    return undefined;
  }
  const { plannedStart, openingIntervals } = planned;
  const day = trip.days.find((candidate) => candidate.date === stop.date);
  if (
    findPlace(trip, stop.refId)?.bestTime === 'sunset' &&
    day?.sunset !== undefined &&
    plannedStart <= day.sunset
  ) {
    return { kind: 'sunset', time: day.sunset };
  }
  const eventTime = findEventTime(stop, { plannedStart, dayEvents: day?.events });
  const isOpeningTime = openingIntervals?.some((interval) => interval.startMinutes === eventTime);
  return eventTime === undefined || isOpeningTime === true
    ? undefined
    : { kind: 'event', time: eventTime };
}
