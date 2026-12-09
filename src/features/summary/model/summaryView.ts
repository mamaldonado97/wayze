import { calculateTripBudget, type TripBudget } from '../../../domain/budget';
import { buildGoogleMapsDirectionsUrl } from '../../../domain/routing';
import { formatTimeOfDay } from '../../../domain/schedule';
import {
  getAccommodationPlaceQuery,
  getStopsOfDate,
  getTripBase,
  getTripBaseAddress,
  type MealSelections,
  type Trip,
} from '../../../domain/trip';
import { es, formatMoney, formatMoneyRange, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import type { Fact } from '../../../shared/ui';

export interface DaySummaryView {
  readonly date: string;
  readonly title: string;
  readonly link: string;
  readonly details: readonly string[];
  readonly events: string | undefined;
}

/**
 * Where the travellers sleep (or, on a day trip by car, where they said they
 * arrive), with directions to it from wherever they are.
 */
export interface AccommodationView {
  readonly title: string;
  readonly address: string;
  readonly directionsUrl: string;
}

export interface SummaryView {
  /** `undefined` on a day trip with no address to go to. */
  readonly accommodation: AccommodationView | undefined;
  readonly budget: TripBudget;
  readonly budgetFacts: readonly Fact[];
  readonly days: readonly DaySummaryView[];
}

function buildBudgetFacts(budget: TripBudget, currency: string): Fact[] {
  return [
    {
      label: es.summary.meals,
      value: formatMoneyRange(budget.meals.minimum, budget.meals.maximum, currency),
    },
    { label: es.summary.transfers, value: formatMoney(budget.transfers, currency) },
    { label: es.summary.tickets, value: formatMoney(budget.tickets, currency) },
    {
      label: es.summary.total,
      value: formatMoneyRange(budget.total.minimum, budget.total.maximum, currency),
    },
  ];
}

function buildAccommodationView(trip: Trip): AccommodationView | undefined {
  const address = getTripBaseAddress(trip.overview);
  if (address === undefined) {
    return undefined;
  }
  return {
    title:
      getTripBase(trip.overview) === 'accommodation'
        ? es.summary.accommodationTitle
        : es.summary.startingPointTitle,
    address,
    directionsUrl: buildGoogleMapsDirectionsUrl(getAccommodationPlaceQuery(trip.overview)),
  };
}

/** Budget per person and one card per day; notices and practical info are shown as they come. */
export function buildSummaryView(params: {
  trip: Trip;
  tripId: string;
  selections: MealSelections;
}): SummaryView {
  const { trip, tripId, selections } = params;
  const budget = calculateTripBudget(trip, selections);
  const days = trip.days.map((day) => {
    const stopCount = getStopsOfDate(trip, day.date).filter(
      (stop) => stop.kind === 'activity' || stop.kind === 'meal',
    ).length;
    return {
      date: day.date,
      title: formatShortDate(day.date),
      link: routes.day(tripId, day.date),
      details: [
        es.summary.dayStops(stopCount),
        ...(day.sunset === undefined ? [] : [es.summary.daySunset(formatTimeOfDay(day.sunset))]),
        ...(day.isHoliday ? [es.summary.holiday] : []),
      ],
      events: day.events,
    };
  });
  return {
    accommodation: buildAccommodationView(trip),
    budget,
    budgetFacts: buildBudgetFacts(budget, trip.overview.currency),
    days,
  };
}
