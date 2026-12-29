import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import {
  getDeparture,
  getStopId,
  getStopToHeadTo,
  type ItineraryFocus,
  type ItineraryStop,
  type MealSelections,
  type Trip,
} from '../../../domain/trip';
import { es, formatDuration, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { getMinutesBehindPlan } from './behindPlan';
import { buildNextStopDirectionsUrl } from './nextStopDirections';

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
  /** "Vais 40 min por detrás del plan", when leaving now reaches the stop that late. */
  readonly behindHint: string | undefined;
}

function getStopLink(tripId: string, stop: ItineraryStop): string | undefined {
  if (stop.kind === 'activity') {
    return routes.place(tripId, stop.refId);
  }
  return stop.kind === 'meal' ? routes.meal(tripId, getStopId(stop)) : undefined;
}

/** When to set off for `stop`; "Sal ya" once that time is past. */
function describeLeaveTime(trip: Trip, stop: ItineraryStop, now: Date): string | undefined {
  const departure = getDeparture(trip, stop, now);
  if (departure === undefined) {
    return undefined;
  }
  const duration = formatDuration(departure.legMinutes);
  return departure.leaveTime === undefined
    ? es.day.leaveNow(duration)
    : es.day.leaveAt(formatTimeOfDay(departure.leaveTime), duration);
}

/** «Vais 40 min por detrás del plan»: the ticks keep the card where the travellers are, so it says so. */
function describeBehindPlan(minutesLate: number | undefined): string | undefined {
  const minutesBehind = getMinutesBehindPlan(minutesLate);
  return minutesBehind === undefined ? undefined : es.day.behindPlan(formatDuration(minutesBehind));
}

/**
 * What the «Siguiente» card shows. While the travellers are at a stop, the
 * card already points to the one after it, where «Cómo llegar» is useful
 * (the timeline marks the current one «Ahora»); on the last stop of the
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
  const stop = getStopToHeadTo(focus);
  const time = formatTimeOfDay(stop.startTime);
  const isAtLastStop = focus.isUnderWay && stop === focus.stop;
  return {
    stopId: getStopId(stop),
    label: isAtLastStop
      ? es.day.nowLabel(time)
      : es.day.nextLabel(time, stop.date === params.date ? undefined : formatShortDate(stop.date)),
    title: stop.title,
    link: getStopLink(params.tripId, stop),
    directionsUrl: buildNextStopDirectionsUrl({
      trip,
      stop,
      mealSelections: params.mealSelections,
      now,
    }),
    leaveHint: describeLeaveTime(trip, stop, now),
    behindHint: describeBehindPlan(focus.minutesLate),
  };
}
