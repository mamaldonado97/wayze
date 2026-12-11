import type { DayScheduleResult, MissedMoment, TripDecisions } from '../../../domain/replanning';
import { formatTimeOfDay } from '../../../domain/schedule';
import {
  findRestaurant,
  findStopById,
  getSelectedMealOptionId,
  getStopId,
  type ItineraryStop,
  type Trip,
} from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';

/** A warning about one stop, with where to fix it when there is somewhere to go. */
export interface StopWarning {
  readonly text: string;
  readonly link: { readonly to: string; readonly label: string } | undefined;
  /** Set for a visit or meal closed or reached too late, and not booked: it can leave the day. */
  readonly removableStop?: RemovableStop;
}

export interface RemovableStop {
  readonly stopId: string;
  readonly title: string;
}

export interface ClosureWarningParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: Pick<TripDecisions, 'mealSelections'>;
  readonly schedule: DayScheduleResult;
}

/** The way out of a stop that is booked: only the travellers can change or drop it. */
function buildReservationsLink(tripId: string): StopWarning['link'] {
  return { to: routes.reservations(tripId), label: es.replanning.recover.editBooking };
}

function isBooked(schedule: DayScheduleResult, stopId: string): boolean {
  return schedule.scheduledStops.some(({ stop }) => stop.stopId === stopId && stop.hasBooking);
}

/** With every restaurant closed, the meal itself can leave the day. */
function buildNoOtherOptionWarning(
  { schedule, tripId }: ClosureWarningParams,
  stop: ItineraryStop,
): StopWarning {
  const text = es.replanning.preview.noOtherOption(stop.title);
  const stopId = getStopId(stop);
  return isBooked(schedule, stopId)
    ? { text, link: buildReservationsLink(tripId) }
    : { text, link: undefined, removableStop: { stopId, title: stop.title } };
}

function listMealClosureWarnings(params: ClosureWarningParams, stopId: string): StopWarning[] {
  const { plannedTrip, tripId, decisions, schedule } = params;
  const warning = schedule.mealWarnings.find((candidate) => candidate.stopId === stopId);
  const stop = findStopById(plannedTrip, stopId);
  if (warning === undefined || stop === undefined) {
    return [];
  }
  const restaurantId = getSelectedMealOptionId(stop, decisions.mealSelections);
  const { preview } = es.replanning;
  const count = warning.openAlternativeIds.length;
  return [
    {
      text: preview.mealClosed(findRestaurant(plannedTrip, restaurantId)?.name ?? stop.title),
      link:
        count === 0
          ? undefined
          : { to: routes.meal(tripId, stopId), label: preview.otherOptions(count) },
    },
    ...(count === 0 ? [buildNoOtherOptionWarning(params, stop)] : []),
  ];
}

function describeMissedMoment(title: string, { moment, start }: MissedMoment): string {
  const { afterSunset, afterEvent } = es.replanning.preview;
  const describe = moment.kind === 'sunset' ? afterSunset : afterEvent;
  return describe({
    title,
    arrival: formatTimeOfDay(start),
    planned: formatTimeOfDay(moment.time),
  });
}

/** Why a visit is no longer worth it: it is closed or, if open, what it was planned for is over. */
function describeVisitProblem(
  schedule: DayScheduleResult,
  stopId: string,
  title: string,
): string | undefined {
  if (schedule.openingHourWarningStopIds.includes(stopId)) {
    return es.replanning.preview.closedVisit(title);
  }
  const missed = schedule.missedMoments.find((candidate) => candidate.stopId === stopId);
  return missed === undefined ? undefined : describeMissedMoment(title, missed);
}

/**
 * What the new times spoil at one stop: the meal's restaurant closed (with
 * the options still open), the visit closed, or its sunset or event missed.
 */
export function listStopClosureWarnings(
  params: ClosureWarningParams,
  stopId: string,
): StopWarning[] {
  const { plannedTrip, schedule } = params;
  const hasBooking = isBooked(schedule, stopId);
  const title = findStopById(plannedTrip, stopId)?.title ?? stopId;
  const problem = describeVisitProblem(schedule, stopId, title);
  const visitWarnings =
    problem === undefined
      ? []
      : [
          {
            text: problem,
            link: hasBooking ? buildReservationsLink(params.tripId) : undefined,
            ...(hasBooking ? {} : { removableStop: { stopId, title } }),
          },
        ];
  return [...listMealClosureWarnings(params, stopId), ...visitWarnings];
}

/**
 * The closure warnings of the stops after `afterStopId` (the whole day when
 * `undefined`). The stop where the travellers are is left out: they are already there.
 */
export function listClosureWarningsAfter(
  params: ClosureWarningParams & { readonly afterStopId: string | undefined },
): StopWarning[] {
  const { scheduledStops } = params.schedule;
  // -1 when there is no such stop: the whole day.
  const afterIndex = scheduledStops.findIndex(
    (scheduled) => scheduled.stop.stopId === params.afterStopId,
  );
  return scheduledStops
    .slice(afterIndex + 1)
    .flatMap((scheduled) => listStopClosureWarnings(params, scheduled.stop.stopId));
}
