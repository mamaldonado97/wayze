import { MINUTES_PER_DAY, type IsoDate } from '../../../../domain/schedule';
import {
  getDepartureBufferMinutes,
  type ItineraryStop,
  type Restaurant,
  type Trip,
} from '../../../../domain/trip';
import { LIST_SEPARATOR } from '../../../../schema';
import { es } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';

const { messages, expected } = es.importValidation;

export const MEAL_OPTIONS_PER_MEAL = 3;
const MAXIMUM_UPSCALE_OPTIONS = 1;
const MINIMUM_BUDGET_OPTIONS = 1;

function checkOptionCount(stop: ItineraryStop, rowNumber: number): ValidationIssue[] {
  const distinctOptionCount = new Set(stop.mealOptionIds).size;
  if (distinctOptionCount === MEAL_OPTIONS_PER_MEAL) {
    return [];
  }
  return [
    createIssue({
      code: 'MEAL_OPTIONS_COUNT_INVALID',
      section: 'itinerario',
      rowNumber,
      column: 'opciones_ids',
      receivedValue: stop.mealOptionIds.join(LIST_SEPARATOR),
      expectedDescription: expected.threeOptions,
      message: messages.mealOptionsCountInvalid(distinctOptionCount),
    }),
  ];
}

/** Warns unless there is a budget option and at most one upscale one; unknown ranges are not judged. */
function checkPriceRangeMix(options: readonly Restaurant[], rowNumber: number): ValidationIssue[] {
  const priceRanges = options.map((option) => option.priceRange);
  if (priceRanges.includes(undefined)) {
    return [];
  }
  const budgetCount = priceRanges.filter((range) => range === 'budget').length;
  const upscaleCount = priceRanges.filter((range) => range === 'upscale').length;
  if (budgetCount >= MINIMUM_BUDGET_OPTIONS && upscaleCount <= MAXIMUM_UPSCALE_OPTIONS) {
    return [];
  }
  return [
    createIssue({
      code: 'MEAL_PRICE_RANGE_MIX',
      section: 'itinerario',
      rowNumber,
      column: 'opciones_ids',
      receivedValue: options.map((option) => option.id).join(LIST_SEPARATOR),
      message: messages.mealPriceRangeMix,
    }),
  ];
}

const MINUTES_PER_HOUR = 60;
/** Hours that, spent whole at the destination, always include a lunch or a dinner. */
const MEAL_WINDOWS = [
  { start: 12 * MINUTES_PER_HOUR, end: 16 * MINUTES_PER_HOUR },
  { start: 19 * MINUTES_PER_HOUR, end: 22 * MINUTES_PER_HOUR },
] as const;

/** Whether travellers are there for all of a lunch or a dinner time, by when they arrive and leave. */
function hasMealTime(trip: Trip, date: IsoDate): boolean {
  const { arrival, departure } = trip.overview.travel;
  const start = arrival.dateTime.date === date ? arrival.dateTime.minutesOfDay : 0;
  const end =
    departure.dateTime.date === date
      ? departure.dateTime.minutesOfDay - getDepartureBufferMinutes(trip.overview.travel)
      : MINUTES_PER_DAY;
  return MEAL_WINDOWS.some((window) => start <= window.start && window.end <= end);
}

/**
 * A day with visits and not a single meal is a plan the AI left half done.
 * Only for a new answer: a trip already saved must never stop opening for it.
 */
export function validateDayMeals(trip: Trip): ValidationIssue[] {
  return trip.days.flatMap(({ date }, index) => {
    const kinds = trip.itinerary.filter((stop) => stop.date === date).map((stop) => stop.kind);
    const isHalfDone = kinds.includes('activity') && !kinds.includes('meal');
    return isHalfDone && hasMealTime(trip, date)
      ? [
          createIssue({
            code: 'DAY_WITHOUT_MEALS',
            section: 'dias',
            rowNumber: index + 1,
            column: 'paradas',
            expectedDescription: expected.dayMeals,
            message: messages.dayWithoutMeals(date),
          }),
        ]
      : [];
  });
}

/** Each meal offers three different options, mixing price ranges. */
export function validateMeals(trip: Trip): ValidationIssue[] {
  return trip.itinerary.flatMap((stop, index) => {
    if (stop.kind !== 'meal') {
      return [];
    }
    const rowNumber = index + 1;
    const options = trip.restaurants.filter((restaurant) =>
      stop.mealOptionIds.includes(restaurant.id),
    );
    return [...checkOptionCount(stop, rowNumber), ...checkPriceRangeMix(options, rowNumber)];
  });
}
