import {
  buildDayScheduleInput,
  listDayAdjustments,
  rescheduleDay,
  type TripDecisions,
} from '../../../domain/replanning';
import { parseTimeOfDay } from '../../../domain/schedule';
import {
  findPlace,
  findRestaurant,
  findStopById,
  listReservations,
  type Trip,
} from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { formatHoursOnDate } from './openingHoursText';

/**
 * «Con esta hora la visita no cabe en su horario de ese día (09:30–17:30).»
 * when booking `reservationId` at `time` finds it closed; `undefined` when it
 * fits, when its hours are unknown or when the plan already had that time.
 */
export function findBookingClosure(params: {
  readonly plannedTrip: Trip;
  readonly decisions: TripDecisions;
  readonly reservationId: string;
  readonly time: string;
}): string | undefined {
  const { plannedTrip, decisions, reservationId, time } = params;
  const date = listReservations(plannedTrip).find(
    (reservation) => reservation.reservationId === reservationId,
  )?.date;
  if (date === undefined || !parseTimeOfDay(time).ok) {
    return undefined;
  }
  const schedule = rescheduleDay(
    buildDayScheduleInput({
      trip: plannedTrip,
      date,
      mealSelections: decisions.mealSelections,
      // Alone: another booking that finds its place closed is not this one's problem.
      bookings: { [reservationId]: { time, note: undefined } },
      adjustments: listDayAdjustments(decisions.dayChanges, date),
    }),
  );
  const closedStopIds = [
    ...schedule.openingHourWarningStopIds,
    ...schedule.mealWarnings.map((warning) => warning.stopId),
  ];
  const isClosed = schedule.scheduledStops.some(
    ({ stop, isAnchor }) =>
      isAnchor &&
      closedStopIds.includes(stop.stopId) &&
      isBookedStop(plannedTrip, stop.stopId, reservationId),
  );
  const location =
    findPlace(plannedTrip, reservationId) ?? findRestaurant(plannedTrip, reservationId);
  return isClosed
    ? es.reservations.closedAtTime(formatHoursOnDate(location?.openingHours, date))
    : undefined;
}

function isBookedStop(trip: Trip, stopId: string, reservationId: string): boolean {
  const stop = findStopById(trip, stopId);
  return (
    stop !== undefined &&
    (stop.refId === reservationId || stop.mealOptionIds.includes(reservationId))
  );
}
