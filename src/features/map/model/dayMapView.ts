import { formatTimeOfDay, listIsoDatesBetween, type IsoDate } from '../../../domain/schedule';
import { buildGoogleMapsRouteUrl, canBuildGoogleMapsRoute } from '../../../domain/routing';
import {
  findRestaurant,
  getAccommodationPlaceQuery,
  getSelectedMealOptionId,
  getStopCoordinates,
  getStopId,
  getStopPlaceQuery,
  getStopsOfDate,
  getTripBase,
  isAirportStop,
  type Coordinates,
  type ItineraryStop,
  type MealSelections,
  type Trip,
  type TripBase,
} from '../../../domain/trip';
import { es, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import type { IconName, TabLink } from '../../../shared/ui';

/** What a marker tells apart at a glance: somewhere to see, somewhere to eat, or an end of the day. */
export type MapPointTone = 'visit' | 'meal' | 'end';

/** The tones the legend explains; the ends of the day have their own icon. */
export type LegendTone = Exclude<MapPointTone, 'end'>;

const LEGEND_TONES: readonly LegendTone[] = ['visit', 'meal'];

/**
 * A numbered stop, or one of the day's ends: the accommodation (a house), the
 * car park on a day trip by car (a car) or, when flying, the airport on the
 * arrival and departure days (a plane).
 */
export type MapMarker = 'stop' | 'accommodation' | 'parking' | 'airport';

/** The icon of each of the day's ends, on the map and in the list of points. */
export const END_MARKER_ICONS: Readonly<Record<Exclude<MapMarker, 'stop'>, IconName>> = {
  accommodation: 'home',
  parking: 'car',
  airport: 'plane',
};

export interface MapPoint {
  /** Unique within the day: the stop id, or the end it stands for. */
  readonly pointId: string;
  readonly marker: MapMarker;
  /** Position among the numbered stops; the day's ends are not numbered. */
  readonly order: number | undefined;
  readonly title: string;
  readonly time: string | undefined;
  readonly tone: MapPointTone;
  readonly coordinates: Coordinates;
  /** What Google Maps searches for, so routes go through the places themselves. */
  readonly placeQuery: string;
  readonly link: string;
  readonly isLunch: boolean;
  /** The plan goes on from here in the travellers' own car. */
  readonly isLeftByCar: boolean;
}

export type DayRouteKind = 'morning' | 'afternoon' | 'fullDay';

export interface DayRoute {
  readonly kind: DayRouteKind;
  readonly label: string;
  readonly description: string;
  readonly url: string;
}

export interface DayMapView {
  readonly tabs: readonly TabLink[];
  readonly points: readonly MapPoint[];
  /** Only when the day has both: with one kind there is nothing to tell apart. */
  readonly legend: readonly LegendTone[];
  /** Those that fit in a Google Maps link. */
  readonly routes: readonly DayRoute[];
  /** Stops nobody could locate, so the map does not leave them out in silence. */
  readonly unlocatedTitles: readonly string[];
  /** The whole day has more stops than Google Maps accepts in one link. */
  readonly isFullDayTooLong: boolean;
}

/** Where the days start and end: a house for the accommodation, a car on a day trip by car. */
function getBaseMarker(trip: Trip): 'accommodation' | 'parking' {
  return getTripBase(trip.overview) === 'accommodation' ? 'accommodation' : 'parking';
}

const BASE_TITLES: Readonly<Record<TripBase, string>> = {
  accommodation: es.map.accommodation,
  startingPoint: es.map.startingPoint,
  parking: es.map.parking,
  // Never shown: a trip with no base has no points at its ends.
  none: es.map.accommodation,
};

function getBaseTitle(trip: Trip): string {
  return BASE_TITLES[getTripBase(trip.overview)];
}

/** By car, arriving and leaving happen at the accommodation (or car park), so they show it. */
function getMarker(trip: Trip, stop: ItineraryStop): MapMarker {
  if (isAirportStop(trip, stop)) {
    return 'airport';
  }
  return stop.kind === 'activity' || stop.kind === 'meal' ? 'stop' : getBaseMarker(trip);
}

function getTone(stop: ItineraryStop): MapPointTone {
  if (stop.kind === 'meal') {
    return 'meal';
  }
  return stop.kind === 'activity' ? 'visit' : 'end';
}

function isLunchStop(trip: Trip, stop: ItineraryStop, selections: MealSelections): boolean {
  return (
    stop.kind === 'meal' &&
    findRestaurant(trip, getSelectedMealOptionId(stop, selections))?.mealMoment === 'lunch'
  );
}

function getPointLink(params: { tripId: string; date: IsoDate; stop: ItineraryStop }): string {
  const { tripId, date, stop } = params;
  if (stop.kind === 'activity') {
    return routes.place(tripId, stop.refId);
  }
  return stop.kind === 'meal' ? routes.meal(tripId, getStopId(stop)) : routes.day(tripId, date);
}

interface DayMapParams {
  readonly trip: Trip;
  readonly tripId: string;
  readonly date: IsoDate;
  readonly selections: MealSelections;
}

function buildStopPoints({ trip, tripId, date, selections }: DayMapParams): MapPoint[] {
  const points: MapPoint[] = [];
  let stopCount = 0;
  for (const stop of getStopsOfDate(trip, date)) {
    const coordinates = getStopCoordinates(trip, stop, selections);
    const placeQuery = getStopPlaceQuery(trip, stop, selections);
    if (coordinates !== undefined && placeQuery !== undefined) {
      const marker = getMarker(trip, stop);
      stopCount += marker === 'stop' ? 1 : 0;
      points.push({
        pointId: getStopId(stop),
        marker,
        order: marker === 'stop' ? stopCount : undefined,
        title: marker === 'accommodation' || marker === 'parking' ? getBaseTitle(trip) : stop.title,
        time: formatTimeOfDay(stop.startTime),
        tone: getTone(stop),
        coordinates,
        placeQuery,
        link: getPointLink({ tripId, date, stop }),
        isLunch: isLunchStop(trip, stop, selections),
        isLeftByCar: stop.transferToNext.mode === 'car',
      });
    }
  }
  return points;
}

/** Visits and meals only: an airport without a position is not missed on the map. */
function listUnlocatedTitles({ trip, date, selections }: DayMapParams): string[] {
  return getStopsOfDate(trip, date)
    .filter((stop) => stop.kind === 'activity' || stop.kind === 'meal')
    .filter((stop) => getStopCoordinates(trip, stop, selections) === undefined)
    .map((stop) => stop.title);
}

function buildAccommodationPoint(params: DayMapParams, end: 'start' | 'end'): MapPoint {
  const { overview } = params.trip;
  const marker = getBaseMarker(params.trip);
  return {
    pointId: `accommodation-${end}`,
    marker,
    order: undefined,
    title: getBaseTitle(params.trip),
    time: undefined,
    tone: 'end',
    coordinates: overview.accommodationCoordinates,
    placeQuery: getAccommodationPlaceQuery(overview),
    link: routes.summary(params.tripId),
    isLunch: false,
    isLeftByCar: false,
  };
}

/** A day trip by plane goes from airport to airport: there is nowhere else to start or end. */
function hasBase(trip: Trip): boolean {
  return getTripBase(trip.overview) !== 'none';
}

/**
 * The day's stops between its two ends: it leaves from the accommodation
 * (or, when flying, the airport on arrival) and goes back to it (or to the
 * airport on departure), so the map shows how far the day's route is from
 * where one sleeps. Arriving or leaving by car is already at the accommodation.
 */
function buildPoints(params: DayMapParams): MapPoint[] {
  const stops = getStopsOfDate(params.trip, params.date);
  const points = buildStopPoints(params);
  if (points.length === 0 || !hasBase(params.trip)) {
    return points;
  }
  const startsAtAnEnd = stops[0]?.kind === 'arrival' || stops[0]?.kind === 'accommodation';
  const lastKind = stops.at(-1)?.kind;
  const endsAtAnEnd = lastKind === 'departure' || lastKind === 'accommodation';
  return [
    ...(startsAtAnEnd ? [] : [buildAccommodationPoint(params, 'start')]),
    ...points,
    ...(endsAtAnEnd ? [] : [buildAccommodationPoint(params, 'end')]),
  ];
}

/** Walked, unless some leg is by car: Google Maps takes one way of travelling per link. */
function buildRoute(kind: DayRouteKind, points: readonly MapPoint[]): DayRoute | undefined {
  const first = points.at(0);
  const last = points.at(-1);
  const isByCar = points.slice(0, -1).some((point) => point.isLeftByCar);
  const url = buildGoogleMapsRouteUrl(
    points.map((point) => point.placeQuery),
    isByCar ? 'driving' : 'walking',
  );
  if (first === undefined || last === undefined || points.length < 2 || url === undefined) {
    return undefined;
  }
  const stops = es.map.routeStops(first.title, last.title, points.length);
  return {
    kind,
    label: es.map.routes[kind],
    description: isByCar ? es.map.routeStopsByCar(stops) : stops,
    url,
  };
}

/**
 * Morning (start to lunch), afternoon (lunch to the end) and the whole day.
 * Lunch belongs to both halves, so the afternoon starts where the morning ends.
 */
function buildDayRoutes(points: readonly MapPoint[]): DayRoute[] {
  const lunchIndex = points.findIndex((point) => point.isLunch);
  const hasHalves = lunchIndex > 0 && lunchIndex < points.length - 1;
  const candidates = [
    hasHalves ? buildRoute('morning', points.slice(0, lunchIndex + 1)) : undefined,
    hasHalves ? buildRoute('afternoon', points.slice(lunchIndex)) : undefined,
    buildRoute('fullDay', points),
  ];
  return candidates.filter((route) => route !== undefined);
}

/** The located stops of a day, numbered in visiting order, and the Google Maps routes through them. */
export function buildDayMapView(params: DayMapParams): DayMapView {
  const { trip, tripId } = params;
  const points = buildPoints(params);
  const tabs = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate).map(
    (tripDate, index) => ({
      to: routes.map(tripId, tripDate),
      label: es.day.tabLabel(index + 1),
      detail: formatShortDate(tripDate),
    }),
  );
  // The airport legs are neither walked nor driven by the travellers: left out of the routes.
  const routePoints = points.filter((point) => point.marker !== 'airport');
  const hasBothTones = LEGEND_TONES.every((tone) => points.some((point) => point.tone === tone));
  return {
    tabs,
    points,
    legend: hasBothTones ? LEGEND_TONES : [],
    routes: buildDayRoutes(routePoints),
    unlocatedTitles: listUnlocatedTitles(params),
    isFullDayTooLong: routePoints.length > 1 && !canBuildGoogleMapsRoute(routePoints.length),
  };
}
