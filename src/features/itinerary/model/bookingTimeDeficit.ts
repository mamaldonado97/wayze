import {
  buildDayScheduleInput,
  listDayAdjustments,
  rescheduleDay,
  type TripDecisions,
} from '../../../domain/replanning';
import { parseTimeOfDay } from '../../../domain/schedule';
import { listReservations, type Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { describeAnchor } from './anchorName';

/** A booking time with which the day no longer reaches a fixed time. */
export interface BookingTimeDeficit {
  /** «Con esta hora no llegáis a la salida al aeropuerto: faltan 5 min.» */
  readonly warning: string;
  /** «Ajustar itinerario» for that day, once the booking is saved. */
  readonly adjustLink: string;
}

/**
 * Whether booking `reservationId` at `time` makes its day miss a fixed time,
 * with the rest of the travellers' decisions as they are. `undefined` when
 * the day still fits, or the time or the reservation's day are unknown.
 */
export function findBookingTimeDeficit(params: {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: TripDecisions;
  readonly reservationId: string;
  readonly time: string;
}): BookingTimeDeficit | undefined {
  const { plannedTrip, decisions, reservationId, time } = params;
  const date = listReservations(plannedTrip).find(
    (reservation) => reservation.reservationId === reservationId,
  )?.date;
  if (date === undefined || !parseTimeOfDay(time).ok) {
    return undefined;
  }
  const { deficits } = rescheduleDay(
    buildDayScheduleInput({
      trip: plannedTrip,
      date,
      mealSelections: decisions.mealSelections,
      bookings: { ...decisions.bookings, [reservationId]: { time, note: undefined } },
      adjustments: listDayAdjustments(decisions.dayChanges, date),
    }),
  );
  const [deficit] = deficits;
  if (deficit === undefined) {
    return undefined;
  }
  return {
    warning: es.reservations.missesFixedTime(
      describeAnchor(plannedTrip, deficit.anchorStopId),
      formatDuration(deficit.minutes),
    ),
    adjustLink: routes.adjustItinerary(params.tripId, { date, fromStopId: undefined, minutes: 0 }),
  };
}
