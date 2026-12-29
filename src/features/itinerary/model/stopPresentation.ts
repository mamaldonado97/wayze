import {
  findPlace,
  findRestaurant,
  getSelectedMealOptionId,
  type ItineraryStop,
  type MealSelections,
  type Transfer,
  type Trip,
} from '../../../domain/trip';
import { es, formatDistance, formatDuration } from '../../../shared/i18n';
import type { BadgeTone } from '../../../shared/ui';

export interface StopTag {
  readonly label: string;
  readonly tone: BadgeTone;
}

const RECOMMENDATION_TONE = { free: 'free', exteriorOnly: 'exterior', pay: 'paid' } as const;

/** The badge of a stop: its ticket recommendation for visits, "Comida" for meals. */
export function getStopTag(trip: Trip, stop: ItineraryStop): StopTag | undefined {
  if (stop.kind === 'meal') {
    return { label: es.tags.meal, tone: 'meal' };
  }
  const place = stop.kind === 'activity' ? findPlace(trip, stop.refId) : undefined;
  return place === undefined
    ? undefined
    : { label: es.tags[place.recommendation], tone: RECOMMENDATION_TONE[place.recommendation] };
}

/**
 * The badge of a stop in the day's timeline, only when it changes what to do
 * there. Most visits are free and a meal already says so in its details:
 * repeated on every card, those badges hid the ones that matter.
 */
export function getNotableStopTag(trip: Trip, stop: ItineraryStop): StopTag | undefined {
  const tag = getStopTag(trip, stop);
  return tag?.tone === 'free' || tag?.tone === 'meal' ? undefined : tag;
}

/** One line under the title: what the place is, or the restaurant chosen for a meal. */
export function getStopDescription(
  trip: Trip,
  stop: ItineraryStop,
  selections: MealSelections,
): string | undefined {
  if (stop.kind === 'activity') {
    return findPlace(trip, stop.refId)?.description;
  }
  if (stop.kind === 'meal') {
    const chosen = findRestaurant(trip, getSelectedMealOptionId(stop, selections));
    return chosen === undefined ? undefined : es.day.mealChosen(chosen.name);
  }
  return stop.notes;
}

/** "A pie · 15 min · 950 m", or `undefined` when there is no leg to describe. */
export function describeTransfer(transfer: Transfer): string | undefined {
  if (transfer.mode === 'none' || transfer.minutes === 0) {
    return undefined;
  }
  // An estimated leg (a stop in between was skipped) gives only its rough time.
  return transfer.isEstimated
    ? es.day.transfer(
        es.transferModes[transfer.mode],
        es.day.estimatedDuration(formatDuration(transfer.minutes)),
        '',
      )
    : es.day.transfer(
        es.transferModes[transfer.mode],
        formatDuration(transfer.minutes),
        formatDistance(transfer.distanceMeters),
      );
}
