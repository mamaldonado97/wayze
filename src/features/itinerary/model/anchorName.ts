import { isMealClosingLimit, type DayScheduleInput } from '../../../domain/replanning';
import {
  findRestaurant,
  findStopById,
  getSelectedMealOptionId,
  type MealSelections,
  type Trip,
} from '../../../domain/trip';
import { es } from '../../../shared/i18n';

/**
 * How a stop with a fixed time or a latest start is named inside a sentence
 * («No llegáis a la salida al aeropuerto»): the arrival and the departure by
 * what they are, a booked stop by its title.
 */
export function describeAnchor(trip: Trip, stopId: string): string {
  const stop = findStopById(trip, stopId);
  const { anchors } = es.replanning;
  switch (stop?.kind) {
    case 'departure':
      return trip.overview.travel.mode === 'flight'
        ? anchors.departureByPlane
        : anchors.departureByCar;
    case 'arrival':
      return anchors.arrival;
    default:
      return stop?.title ?? stopId;
  }
}

export interface DeficitAnchorParams {
  readonly trip: Trip;
  readonly input: DayScheduleInput;
  readonly mealSelections: MealSelections;
  readonly stopId: string;
}

/** The restaurant a meal capped by its closing time goes to; `undefined` for any other anchor. */
export function findClosingRestaurantName(params: DeficitAnchorParams): string | undefined {
  if (!isMealClosingLimit(params.input, params.stopId)) {
    return undefined;
  }
  const stop = findStopById(params.trip, params.stopId);
  if (stop === undefined) {
    return undefined;
  }
  const restaurantId = getSelectedMealOptionId(stop, params.mealSelections);
  return findRestaurant(params.trip, restaurantId)?.name ?? stop.title;
}

/**
 * {@link describeAnchor}, and for a meal that has to end before its restaurant
 * closes, «Cervejaria Ramiro antes de que cierre».
 */
export function describeDeficitAnchor(params: DeficitAnchorParams): string {
  const restaurant = findClosingRestaurantName(params);
  return restaurant === undefined
    ? describeAnchor(params.trip, params.stopId)
    : es.replanning.anchors.mealClosing(restaurant);
}
