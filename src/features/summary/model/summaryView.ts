import { calculateTripBudget, type TripBudget } from '../../../domain/budget';
import { buildGoogleMapsDirectionsUrl } from '../../../domain/routing';
import {
  getAccommodationPlaceQuery,
  getStopsOfDate,
  getTripBase,
  getTripBaseAddress,
  type MealSelections,
  type Trip,
} from '../../../domain/trip';
import {
  es,
  formatEuroRange,
  formatMoney,
  formatMoneyRange,
  formatShortDate,
  type LocalMoney,
} from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import {
  buildNoticesTopic,
  buildPassTopics,
  buildPracticalTopics,
  type PassTopicView,
  type TopicView,
} from './summaryTopics';

export interface DaySummaryView {
  readonly date: string;
  readonly title: string;
  readonly link: string;
  readonly detail: string;
  readonly isHoliday: boolean;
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

export type BudgetPartKind = 'meals' | 'transfers' | 'tickets';

export interface BudgetPartView {
  readonly kind: BudgetPartKind;
  readonly label: string;
  readonly value: string;
  /** How much of the bar it takes; the meals count with the middle of their range. */
  readonly amount: number;
}

export interface BudgetView {
  readonly total: string;
  /** The total in euros, when the trip is in another currency with a known rate. */
  readonly totalInEuros: string | undefined;
  readonly parts: readonly BudgetPartView[];
  readonly hasUnknownMealPrices: boolean;
}

export interface SummaryView {
  /** `undefined` on a day trip with no address to go to. */
  readonly accommodation: AccommodationView | undefined;
  readonly passes: readonly PassTopicView[];
  readonly notices: TopicView | undefined;
  readonly budget: BudgetView;
  readonly days: readonly DaySummaryView[];
  readonly practicalTopics: readonly TopicView[];
}

function buildBudgetView(budget: TripBudget, money: LocalMoney): BudgetView {
  const { currency, unitsPerEuro } = money;
  const { meals, transfers, tickets, total } = budget;
  return {
    total: formatMoneyRange(total.minimum, total.maximum, currency),
    totalInEuros: formatEuroRange(total.minimum, total.maximum, unitsPerEuro),
    parts: [
      {
        kind: 'meals',
        label: es.summary.meals,
        value: formatMoneyRange(meals.minimum, meals.maximum, currency),
        amount: (meals.minimum + meals.maximum) / 2,
      },
      {
        kind: 'transfers',
        label: es.summary.transfers,
        value: formatMoney(transfers, currency),
        amount: transfers,
      },
      {
        kind: 'tickets',
        label: es.summary.tickets,
        value: formatMoney(tickets, currency),
        amount: tickets,
      },
    ],
    hasUnknownMealPrices: budget.hasUnknownMealPrices,
  };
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

function buildDayViews(trip: Trip, tripId: string): DaySummaryView[] {
  return trip.days.map((day) => {
    const stopCount = getStopsOfDate(trip, day.date).filter(
      (stop) => stop.kind === 'activity' || stop.kind === 'meal',
    ).length;
    return {
      date: day.date,
      title: formatShortDate(day.date),
      link: routes.day(tripId, day.date),
      detail: stopCount === 0 ? es.summary.dayWithoutStops : es.summary.dayStops(stopCount),
      isHoliday: day.isHoliday,
    };
  });
}

/** The trip at a glance; whatever takes reading is in topics, opened one at a time. */
export function buildSummaryView(params: {
  trip: Trip;
  tripId: string;
  selections: MealSelections;
}): SummaryView {
  const { trip, tripId, selections } = params;
  return {
    accommodation: buildAccommodationView(trip),
    passes: buildPassTopics(trip),
    notices: buildNoticesTopic(trip),
    budget: buildBudgetView(calculateTripBudget(trip, selections), trip.overview),
    days: buildDayViews(trip, tripId),
    practicalTopics: buildPracticalTopics(trip),
  };
}
