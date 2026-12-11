import {
  addDaysToIsoDate,
  formatTimeOfDay,
  getVisitOpeningStatus,
  listIsoDatesBetween,
  MEAL_CLOSING_MARGIN_MINUTES,
  MINUTES_PER_DAY,
  type IsoDate,
  type VisitInterval,
  type VisitOpeningStatus,
} from '../../../../domain/schedule';
import type { Trip, VerifiedLocation } from '../../../../domain/trip';
import type { SectionName } from '../../../../schema';
import { es } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';
import type { RowedTimelineEntry } from './itineraryTimeline';

const { messages, expected } = es.importValidation;
const OPENING_HOURS_COLUMN = 'horario_dias_viaje';

interface LocatedRows {
  readonly sectionName: SectionName;
  readonly locations: readonly VerifiedLocation[];
}

function checkCoveredDates(rows: LocatedRows, tripDates: readonly IsoDate[]): ValidationIssue[] {
  return rows.locations.flatMap((location, index) => {
    if (location.openingHours === undefined) {
      return [];
    }
    const listedDates = location.openingHours.map((entry) => entry.date);
    const missingDates = tripDates.filter((date) => !listedDates.includes(date));
    const extraDates = listedDates.filter((date) => !tripDates.includes(date));
    if (missingDates.length === 0 && extraDates.length === 0) {
      return [];
    }
    return [
      createIssue({
        code: 'OPENING_HOURS_DATES_MISMATCH',
        section: rows.sectionName,
        rowNumber: index + 1,
        column: OPENING_HOURS_COLUMN,
        receivedValue: listedDates.join(', '),
        expectedDescription: expected.allDatesOnce(tripDates),
        message: messages.openingHoursDatesMismatch(missingDates, extraDates),
      }),
    ];
  });
}

/** A visit past midnight can be covered by the night interval of its day or by the next day. */
function getBestOpeningStatus(location: VerifiedLocation, visit: VisitInterval) {
  const openingHours = location.openingHours ?? [];
  const status = getVisitOpeningStatus(openingHours, visit);
  if (status === 'open' || visit.startMinutes < MINUTES_PER_DAY) {
    return status;
  }
  const nextDayStatus = getVisitOpeningStatus(openingHours, {
    date: addDaysToIsoDate(visit.date, 1),
    startMinutes: visit.startMinutes - MINUTES_PER_DAY,
    endMinutes: visit.endMinutes - MINUTES_PER_DAY,
  });
  return nextDayStatus === 'open' ? nextDayStatus : status;
}

interface VisitedLocation {
  readonly location: VerifiedLocation;
  /** One of the other options of a meal, not the one planned. */
  readonly isMealAlternative: boolean;
}

function createOpeningIssue(params: {
  readonly entry: RowedTimelineEntry;
  readonly visited: VisitedLocation;
  readonly status: VisitOpeningStatus;
}): ValidationIssue | undefined {
  const { stop, rowNumber } = params.entry.stop;
  const { location: place, isMealAlternative } = params.visited;
  if (params.status === 'open' || params.status === 'unknownDate') {
    return undefined;
  }
  const visitTimes = `${formatTimeOfDay(params.entry.startMinutes)}-${formatTimeOfDay(params.entry.endMinutes)}`;
  const location = {
    section: 'itinerario',
    rowNumber,
    column: stop.kind === 'meal' ? 'opciones_ids' : 'ref_id',
    receivedValue: place.id,
  } as const;
  if (isMealAlternative) {
    return createIssue({
      ...location,
      code: 'MEAL_OPTION_CLOSED',
      message: messages.mealOptionClosed(place.name, stop.date),
    });
  }
  return params.status === 'closedAllDay'
    ? createIssue({
        ...location,
        code: 'CLOSED_ON_DATE',
        message: messages.closedOnDate(place.name, stop.date),
      })
    : createIssue({
        ...location,
        code: 'OUTSIDE_OPENING_HOURS',
        message: messages.outsideOpeningHours(place.name, stop.date, visitTimes),
      });
}

/**
 * What a stop visits, as far as opening hours go. A place seen only from
 * outside does not depend on them. In a meal only the planned restaurant has
 * to be open; the alternatives are just warned about.
 */
function findVisitedLocations(trip: Trip, entry: RowedTimelineEntry): VisitedLocation[] {
  const { stop } = entry.stop;
  if (stop.kind === 'activity') {
    return trip.places
      .filter((place) => place.id === stop.refId && place.recommendation !== 'exteriorOnly')
      .map((location) => ({ location, isMealAlternative: false }));
  }
  if (stop.kind === 'meal') {
    return trip.restaurants
      .filter(
        (restaurant) => restaurant.id === stop.refId || stop.mealOptionIds.includes(restaurant.id),
      )
      .map((location) => ({ location, isMealAlternative: location.id !== stop.refId }));
  }
  return [];
}

function checkVisits(trip: Trip, timelines: readonly (readonly RowedTimelineEntry[])[]) {
  return timelines.flat().flatMap((entry) =>
    findVisitedLocations(trip, entry).flatMap((visited) => {
      if (visited.location.openingHours === undefined) {
        return [];
      }
      const margin = entry.stop.stop.kind === 'meal' ? MEAL_CLOSING_MARGIN_MINUTES : 0;
      const status = getBestOpeningStatus(visited.location, {
        date: entry.stop.stop.date,
        startMinutes: entry.startMinutes,
        endMinutes: Math.max(entry.startMinutes, entry.endMinutes - margin),
      });
      const issue = createOpeningIssue({ entry, visited, status });
      return issue === undefined ? [] : [issue];
    }),
  );
}

/** Opening hours cover every trip date, and no visit or meal falls when the place is closed. */
export function validateOpeningHours(
  trip: Trip,
  timelines: readonly (readonly RowedTimelineEntry[])[],
): ValidationIssue[] {
  const tripDates = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate);
  return [
    ...checkCoveredDates({ sectionName: 'lugares', locations: trip.places }, tripDates),
    ...checkCoveredDates({ sectionName: 'restaurantes', locations: trip.restaurants }, tripDates),
    ...checkVisits(trip, timelines),
  ];
}
