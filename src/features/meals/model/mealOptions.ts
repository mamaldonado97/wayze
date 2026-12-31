import { formatOpeningHoursOnDate } from '../../../domain/schedule';
import { buildGoogleMapsPlaceSearchUrl, buildPlaceQuery } from '../../../domain/routing';
import {
  findRestaurant,
  getSelectedMealOptionId,
  type ItineraryStop,
  type MealSelections,
  type Restaurant,
  type Trip,
} from '../../../domain/trip';
import { es, formatMoneyRangeInEuros, type LocalMoney } from '../../../shared/i18n';

export interface MealOptionView {
  readonly restaurant: Restaurant;
  readonly price: string | undefined;
  readonly hours: string;
  readonly priceRangeLabel: string | undefined;
  readonly reservationLabel: string | undefined;
  readonly mapsUrl: string;
  readonly isChosen: boolean;
}

function formatPrice(restaurant: Restaurant, money: LocalMoney): string | undefined {
  const minimum = restaurant.minimumPricePerPerson ?? restaurant.maximumPricePerPerson;
  const maximum = restaurant.maximumPricePerPerson ?? restaurant.minimumPricePerPerson;
  return minimum === undefined || maximum === undefined
    ? undefined
    : es.meals.pricePerPerson(formatMoneyRangeInEuros(minimum, maximum, money));
}

/** The three options of a meal stop, in the prompt's order, with the chosen one marked. */
export function buildMealOptionViews(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly selections: MealSelections;
}): MealOptionView[] {
  const { trip, stop, selections } = params;
  const chosenId = getSelectedMealOptionId(stop, selections);
  return stop.mealOptionIds
    .map((optionId) => findRestaurant(trip, optionId))
    .filter((restaurant) => restaurant !== undefined)
    .map((restaurant) => ({
      restaurant,
      price: formatPrice(restaurant, trip.overview),
      hours: es.meals.hoursToday(
        formatOpeningHoursOnDate({
          openingHours: restaurant.openingHours,
          date: stop.date,
          labels: es.place.openingHoursLabels,
        }),
      ),
      priceRangeLabel:
        restaurant.priceRange === undefined
          ? undefined
          : es.meals.priceRanges[restaurant.priceRange],
      reservationLabel:
        restaurant.reservation === undefined
          ? undefined
          : es.meals.reservations[restaurant.reservation],
      mapsUrl: buildGoogleMapsPlaceSearchUrl(
        buildPlaceQuery(restaurant, trip.overview.destination),
      ),
      isChosen: restaurant.id === chosenId,
    }));
}
