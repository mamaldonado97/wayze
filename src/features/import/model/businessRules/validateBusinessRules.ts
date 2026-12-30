import type { Trip } from '../../../../domain/trip';
import { es } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';
import { validateDeparture } from './departureRules';
import { validateGuide } from './guideRules';
import { buildItineraryTimelines } from './itineraryTimeline';
import { validateItineraryTimes } from './itineraryTimeRules';
import { validateLocations } from './locationRules';
import { validateDayMeals, validateMeals } from './mealRules';
import { validateOpeningHours } from './openingHoursRules';
import { validateTransfers } from './transferRules';
import { validateTripCalendar } from './tripCalendarRules';

export interface BusinessRuleOptions {
  /** v3 always has a guide; in v4 it is optional and only checked once it is there. */
  readonly isGuideExpected: boolean;
  /** A trip saved before transfers were checked. */
  readonly areTransfersAccepted?: boolean;
  /** An answer just pasted: the AI can still be asked for what it left out. */
  readonly isNewAnswer?: boolean;
}

/** Layer 5. Rules of a feasible trip: dates, times, opening hours, departure, meals and guide. */
export function validateBusinessRules(
  trip: Trip,
  options: BusinessRuleOptions = { isGuideExpected: true },
): ValidationIssue[] {
  // With nothing planned, every other rule would only add noise to the one thing to fix.
  if (!trip.itinerary.some((stop) => stop.kind === 'activity')) {
    return [
      createIssue({
        code: 'EMPTY_ITINERARY',
        message: es.importValidation.messages.emptyItinerary,
      }),
    ];
  }
  const timelines = buildItineraryTimelines(trip.itinerary);
  return [
    ...validateTripCalendar(trip),
    ...validateItineraryTimes(timelines),
    ...(options.areTransfersAccepted === true ? [] : validateTransfers(trip)),
    ...validateOpeningHours(trip, timelines),
    ...validateDeparture(trip, timelines),
    ...validateMeals(trip),
    ...(options.isNewAnswer === true ? validateDayMeals(trip) : []),
    ...(options.isGuideExpected ? validateGuide(trip) : []),
    ...validateLocations(trip),
  ];
}
