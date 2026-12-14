import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceSearchUrl,
  type RouteTravelMode,
} from '../../../domain/routing';
import {
  getMinutesUntilStopToday,
  getStopPlaceQuery,
  getTodayDuringTrip,
  type ItineraryStop,
  type MealSelections,
  type TransferMode,
  type Trip,
} from '../../../domain/trip';

/** How Google Maps should route the leg the plan takes to a stop. */
const ROUTE_TRAVEL_MODES: Record<TransferMode, RouteTravelMode | undefined> = {
  walk: 'walking',
  metro: 'transit',
  tram: 'transit',
  bus: 'transit',
  train: 'transit',
  funicular: 'transit',
  ferry: 'transit',
  taxi: 'driving',
  none: undefined,
};

/** The stop before `stop` on the same day, whose transfer is the leg that reaches it. */
export function findStopBefore(trip: Trip, stop: ItineraryStop): ItineraryStop | undefined {
  const dayStops = trip.itinerary.filter((candidate) => candidate.date === stop.date);
  const index = dayStops.indexOf(stop);
  return index > 0 ? dayStops[index - 1] : undefined;
}

/** How Google Maps should route the plan's leg to `stop`; `undefined` lets Google Maps choose. */
export function findRouteTravelModeTo(
  trip: Trip,
  stop: ItineraryStop,
): RouteTravelMode | undefined {
  const legMode = findStopBefore(trip, stop)?.transferToNext.mode;
  return legMode === undefined ? undefined : ROUTE_TRAVEL_MODES[legMode];
}

/**
 * «Cómo llegar» on the next stop card: Google Maps directions from where the
 * traveller is, by the plan's way of getting there. Only for a stop of today:
 * before the trip, directions from home to the destination are no use.
 */
export function buildNextStopDirectionsUrl(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly mealSelections: MealSelections;
  readonly now: Date;
}): string | undefined {
  const { trip, stop } = params;
  if (getMinutesUntilStopToday(trip, stop, params.now) === undefined) {
    return undefined;
  }
  const placeQuery = getStopPlaceQuery(trip, stop, params.mealSelections);
  if (placeQuery === undefined) {
    return undefined;
  }
  return buildGoogleMapsDirectionsUrl(placeQuery, findRouteTravelModeTo(trip, stop));
}

/**
 * «Cómo llegar» on a stop of the day: during the trip, Google Maps directions
 * from where the traveller is, by the plan's way of getting there; before or
 * after it, the place itself. None for the arrival, where they already are.
 */
export function buildStopMapsUrl(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly mealSelections: MealSelections;
  readonly now: Date;
}): string | undefined {
  const { trip, stop } = params;
  const placeQuery =
    stop.kind === 'arrival' ? undefined : getStopPlaceQuery(trip, stop, params.mealSelections);
  if (placeQuery === undefined) {
    return undefined;
  }
  return getTodayDuringTrip(trip, params.now) === undefined
    ? buildGoogleMapsPlaceSearchUrl(placeQuery)
    : buildGoogleMapsDirectionsUrl(placeQuery, findRouteTravelModeTo(trip, stop));
}
