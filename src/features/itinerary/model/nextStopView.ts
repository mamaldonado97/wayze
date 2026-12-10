import { formatTimeOfDay, getLocalDateTimeInZone, type IsoDate } from '../../../domain/schedule';
import {
  canTickOffStop,
  getStopId,
  type ItineraryFocus,
  type ItineraryStop,
  type MealSelections,
  type Trip,
} from '../../../domain/trip';
import { es, formatDuration, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { buildNextStopDirectionsUrl, findStopBefore } from './nextStopDirections';

/** The stop the travellers are at, above the next one: «Ahora: LX Factory · Terminé». */
export interface CurrentStopView {
  readonly stopId: string;
  readonly title: string;
  /** Visits and meals can be ticked off from the card; the accommodation cannot. */
  readonly canBeFinished: boolean;
}

/** The «Siguiente» card of the Day screen, and the compact bar that repeats it. */
export interface NextStopView {
  readonly stopId: string;
  /** "Siguiente · 12:15", "Siguiente · 09:00 · dom, 13 dic" or "Ahora · 19:10" for the last stop. */
  readonly label: string;
  readonly title: string;
  /** Visits open their place and meals their options; other stops lead nowhere. */
  readonly link: string | undefined;
  /** Google Maps directions; only for a stop of today. */
  readonly directionsUrl: string | undefined;
  /** "Sal a las 12:00 · 15 min de trayecto", when there is a leg to it today. */
  readonly leaveHint: string | undefined;
  readonly current: CurrentStopView | undefined;
}

function getStopLink(tripId: string, stop: ItineraryStop): string | undefined {
  if (stop.kind === 'activity') {
    return routes.place(tripId, stop.refId);
  }
  return stop.kind === 'meal' ? routes.meal(tripId, getStopId(stop)) : undefined;
}

/**
 * When to set off for `stop` so as to arrive on time, by the leg the plan
 * takes to it. Only for a stop of today with a leg; "Sal ya" once that time is past.
 */
function describeLeaveTime(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly now: Date;
}): string | undefined {
  const { trip, stop } = params;
  const legMinutes = findStopBefore(trip, stop)?.transferToNext.minutes ?? 0;
  const localNow = getLocalDateTimeInZone(params.now, trip.overview.timeZone);
  if (legMinutes <= 0 || localNow.date !== stop.date) {
    return undefined;
  }
  const leaveMinutes = stop.startTime - legMinutes;
  const duration = formatDuration(legMinutes);
  return leaveMinutes > localNow.minutesOfDay
    ? es.day.leaveAt(formatTimeOfDay(leaveMinutes), duration)
    : es.day.leaveNow(duration);
}

/**
 * What the «Siguiente» card shows. While the travellers are at a stop, the
 * card already points to the one after it (where «Cómo llegar» is useful)
 * and names the current one above, to tick it off; on the last stop of the
 * trip, it shows that one. `undefined` once the trip is over.
 */
export function buildNextStopView(params: {
  readonly trip: Trip;
  readonly tripId: string;
  /** The day on screen: the label adds the date only when the stop is on another one. */
  readonly date: IsoDate;
  readonly now: Date;
  readonly focus: ItineraryFocus | undefined;
  readonly mealSelections: MealSelections;
}): NextStopView | undefined {
  const { trip, focus, now } = params;
  if (focus === undefined) {
    return undefined;
  }
  const followingStop = focus.isUnderWay ? focus.followingStop : undefined;
  const isGoingOn = followingStop !== undefined;
  const stop = followingStop ?? focus.stop;
  const time = formatTimeOfDay(stop.startTime);
  return {
    stopId: getStopId(stop),
    label:
      focus.isUnderWay && !isGoingOn
        ? es.day.nowLabel(time)
        : es.day.nextLabel(
            time,
            stop.date === params.date ? undefined : formatShortDate(stop.date),
          ),
    title: stop.title,
    link: getStopLink(params.tripId, stop),
    directionsUrl: buildNextStopDirectionsUrl({
      trip,
      stop,
      mealSelections: params.mealSelections,
      now,
    }),
    leaveHint: describeLeaveTime({ trip, stop, now }),
    current: isGoingOn
      ? {
          stopId: getStopId(focus.stop),
          title: focus.stop.title,
          canBeFinished: canTickOffStop(focus.stop),
        }
      : undefined,
  };
}
