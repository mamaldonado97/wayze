import {
  addDaysToIsoDate,
  buildDayTimeline,
  countDaysBetween,
  getLocalDateTimeInZone,
  getMinutesSinceDate,
  MINUTES_PER_DAY,
  type IsoDate,
} from '../schedule';
import { buildAddressQuery, buildCoordinatesQuery, buildPlaceQuery } from '../routing';
import { getTripBaseAddress } from './tripBase';
import type { Coordinates, ItineraryStop, Place, Restaurant, Trip, TripOverview } from './trip';

/** Meal option chosen by the traveller for each meal stop, keyed by {@link getStopId}. */
export type MealSelections = Readonly<Record<string, string>>;

/** Stable id of a stop within its trip (`paradaId` in the routes): `"{dia}-{orden}"`. */
export function getStopId(stop: Pick<ItineraryStop, 'dayNumber' | 'order'>): string {
  return `${String(stop.dayNumber)}-${String(stop.order)}`;
}

export function findStopById(trip: Trip, stopId: string): ItineraryStop | undefined {
  return trip.itinerary.find((stop) => getStopId(stop) === stopId);
}

export function getStopsOfDate(trip: Trip, date: IsoDate): ItineraryStop[] {
  return trip.itinerary.filter((stop) => stop.date === date);
}

export function findPlace(trip: Trip, placeId: string): Place | undefined {
  return trip.places.find((place) => place.id === placeId);
}

export function findRestaurant(trip: Trip, restaurantId: string): Restaurant | undefined {
  return trip.restaurants.find((restaurant) => restaurant.id === restaurantId);
}

/** The restaurant the traveller picked for a meal, or the prompt's main option. */
export function getSelectedMealOptionId(stop: ItineraryStop, selections: MealSelections): string {
  const selectedId = selections[getStopId(stop)];
  return selectedId !== undefined && stop.mealOptionIds.includes(selectedId)
    ? selectedId
    : stop.refId;
}

/** Whether a stop is at an airport: arriving or leaving by plane; by car they are at the accommodation. */
export function isAirportStop(trip: Trip, stop: Pick<ItineraryStop, 'kind'>): boolean {
  return trip.overview.travel.mode === 'flight' && isTravelStop(stop);
}

/** Whether a stop is the trip's arrival or departure, whatever the means of travel. */
function isTravelStop(stop: Pick<ItineraryStop, 'kind'>): boolean {
  return stop.kind === 'arrival' || stop.kind === 'departure';
}

/** Where a stop happens on the map, if it has a known position. */
export function getStopCoordinates(
  trip: Trip,
  stop: ItineraryStop,
  selections: MealSelections,
): Coordinates | undefined {
  switch (stop.kind) {
    case 'activity':
      return findPlace(trip, stop.refId)?.coordinates;
    case 'meal':
      return findRestaurant(trip, getSelectedMealOptionId(stop, selections))?.coordinates;
    case 'accommodation':
      return trip.overview.accommodationCoordinates;
    case 'arrival':
    case 'departure': {
      const { travel } = trip.overview;
      return travel.mode === 'flight'
        ? travel[stop.kind].coordinates
        : trip.overview.accommodationCoordinates;
    }
  }
}

/**
 * What Google Maps searches for to find the trip's base: the accommodation's
 * or the starting point's address or, for a car park the AI chose, its position.
 */
export function getAccommodationPlaceQuery(overview: TripOverview): string {
  const address = getTripBaseAddress(overview);
  return address === undefined
    ? buildCoordinatesQuery(overview.accommodationCoordinates)
    : buildAddressQuery(address, overview.destination);
}

/** What Google Maps should search for to open a stop's place by name, if it has a place. */
export function getStopPlaceQuery(
  trip: Trip,
  stop: ItineraryStop,
  selections: MealSelections,
): string | undefined {
  const { destination } = trip.overview;
  switch (stop.kind) {
    case 'activity': {
      const place = findPlace(trip, stop.refId);
      return place === undefined ? undefined : buildPlaceQuery(place, destination);
    }
    case 'meal': {
      const restaurant = findRestaurant(trip, getSelectedMealOptionId(stop, selections));
      return restaurant === undefined ? undefined : buildPlaceQuery(restaurant, destination);
    }
    case 'accommodation':
      return getAccommodationPlaceQuery(trip.overview);
    case 'arrival':
    case 'departure': {
      const { travel } = trip.overview;
      return travel.mode === 'flight'
        ? travel[stop.kind].airport
        : getAccommodationPlaceQuery(trip.overview);
    }
  }
}

/** When a stop starts and ends, in minutes since the first midnight of the trip. */
export interface StopTimesSinceTripStart {
  readonly stop: ItineraryStop;
  readonly startMinutes: number;
  readonly endMinutes: number;
}

/** Each stop in visiting order with its times since the trip started, after-midnight stops included. */
export function listStopTimesSinceTripStart(trip: Trip): StopTimesSinceTripStart[] {
  const stopsByDay = new Map<number, ItineraryStop[]>();
  for (const stop of trip.itinerary) {
    stopsByDay.set(stop.dayNumber, [...(stopsByDay.get(stop.dayNumber) ?? []), stop]);
  }
  return [...stopsByDay.values()].flatMap((dayStops) =>
    buildDayTimeline(
      dayStops.map((stop) => ({
        stop,
        startTime: stop.startTime,
        durationMinutes: stop.durationMinutes,
        transferMinutes: stop.transferToNext.minutes,
      })),
    ).map((entry) => {
      const dayStartMinutes =
        countDaysBetween(trip.overview.startDate, entry.stop.stop.date) * MINUTES_PER_DAY;
      return {
        stop: entry.stop.stop,
        startMinutes: dayStartMinutes + entry.startMinutes,
        endMinutes: dayStartMinutes + entry.endMinutes,
      };
    }),
  );
}

/** The current time in the trip's time zone, in minutes since its first midnight. */
export function getMinutesSinceTripStart(trip: Trip, now: Date): number {
  const localNow = getLocalDateTimeInZone(now, trip.overview.timeZone);
  return getMinutesSinceDate(localNow, trip.overview.startDate);
}

/**
 * Minutes until `stop` starts (negative once it has), if it is a stop of
 * today; `undefined` otherwise. A day that runs past midnight is still today
 * until its stop is over.
 */
export function getMinutesUntilStopToday(
  trip: Trip,
  stop: ItineraryStop,
  now: Date,
): number | undefined {
  const entry = listStopTimesSinceTripStart(trip).find((candidate) => candidate.stop === stop);
  if (entry === undefined) {
    return undefined;
  }
  const nowMinutes = getMinutesSinceTripStart(trip, now);
  const today = getTripToday(trip, now);
  const isThatNight = today === addDaysToIsoDate(stop.date, 1) && nowMinutes < entry.endMinutes;
  return today === stop.date || isThatNight ? entry.startMinutes - nowMinutes : undefined;
}

/**
 * The next stop to start, judged with the current time in the trip's time zone.
 * Before the trip it is the first stop; once the last one has started there is none.
 */
export function getNextStop(trip: Trip, now: Date): ItineraryStop | undefined {
  return getNextStopMatching(trip, now, () => true);
}

/** Like {@link getNextStop}, but only among the stops that satisfy `isWanted`. */
export function getNextStopMatching(
  trip: Trip,
  now: Date,
  isWanted: (stop: ItineraryStop) => boolean,
): ItineraryStop | undefined {
  const nowMinutes = getMinutesSinceTripStart(trip, now);
  return listStopTimesSinceTripStart(trip).find(
    (entry) => entry.startMinutes > nowMinutes && isWanted(entry.stop),
  )?.stop;
}

/** Today in the destination's calendar. */
export function getTripToday(trip: Trip, now: Date): IsoDate {
  return getLocalDateTimeInZone(now, trip.overview.timeZone).date;
}

/**
 * Whether every stop of the day has ended by the destination's clock: there
 * is nothing left to adjust. A day that runs past midnight is over only when
 * its last stop is; a day with no stops, once its date has passed.
 */
export function isDayOver(params: {
  readonly trip: Trip;
  readonly date: IsoDate;
  readonly now: Date;
}): boolean {
  const { trip, date, now } = params;
  const dayEntries = listStopTimesSinceTripStart(trip).filter((entry) => entry.stop.date === date);
  const lastEntry = dayEntries.at(-1);
  return lastEntry === undefined
    ? getTripToday(trip, now) > date
    : lastEntry.endMinutes <= getMinutesSinceTripStart(trip, now);
}

/** Today in the destination's calendar, or `undefined` before and after the trip. */
export function getTodayDuringTrip(trip: Trip, now: Date): IsoDate | undefined {
  const today = getTripToday(trip, now);
  const isDuringTrip = today >= trip.overview.startDate && today <= trip.overview.endDate;
  return isDuringTrip ? today : undefined;
}

/** The day a trip opens on: today while travelling, otherwise the first day. */
export function getFocusDate(trip: Trip, now: Date): IsoDate {
  return getTodayDuringTrip(trip, now) ?? trip.overview.startDate;
}

/** Whole days from `today` to the first day of the trip (0 on that day, negative afterwards). */
export function getDaysUntilTrip(trip: Trip, today: IsoDate): number {
  return countDaysBetween(today, trip.overview.startDate);
}
