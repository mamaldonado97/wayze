import type { DayScheduleResult, TripDecisions } from '../../../domain/replanning';
import {
  findRestaurant,
  findStopById,
  getSelectedMealOptionId,
  type Trip,
} from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';

/** A warning about one stop, with where to fix it when there is somewhere to go. */
export interface StopWarning {
  readonly text: string;
  readonly link: { readonly to: string; readonly label: string } | undefined;
}

export interface ClosureWarningParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: Pick<TripDecisions, 'mealSelections'>;
  readonly schedule: DayScheduleResult;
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
    ...(count === 0 ? [{ text: preview.noOtherOption, link: undefined }] : []),
  ];
}

/**
 * What the new times leave closed at one stop: the meal's restaurant (with
 * the options still open) or the place to visit.
 */
export function listStopClosureWarnings(
  params: ClosureWarningParams,
  stopId: string,
): StopWarning[] {
  const { plannedTrip, schedule } = params;
  const title = findStopById(plannedTrip, stopId)?.title ?? stopId;
  const closedVisit = schedule.openingHourWarningStopIds.includes(stopId)
    ? [{ text: es.replanning.preview.closedVisit(title), link: undefined }]
    : [];
  return [...listMealClosureWarnings(params, stopId), ...closedVisit];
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
