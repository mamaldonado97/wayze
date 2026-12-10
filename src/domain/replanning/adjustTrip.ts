import { estimateTransferDistanceMeters } from '../routing';
import { MINUTES_PER_DAY, type IsoDate } from '../schedule';
import {
  getStopId,
  type Bookings,
  type ItineraryStop,
  type MealSelections,
  type Trip,
} from '../trip';
import { listDayAdjustments, type DayChangesByDate } from './dayChanges';
import { buildDayScheduleInput } from './dayScheduleInput';
import { rescheduleDay, type DayScheduleResult, type ScheduledStop } from './rescheduleDay';

/** What the travellers decided about a trip, besides the plan itself. */
export interface TripDecisions {
  readonly mealSelections: MealSelections;
  readonly bookings: Bookings;
  readonly dayChanges: DayChangesByDate;
}

/** A date of the trip rescheduled with the travellers' decisions. */
export function rescheduleTripDay(
  trip: Trip,
  params: TripDecisions & { readonly date: IsoDate },
): DayScheduleResult {
  return rescheduleDay(
    buildDayScheduleInput({
      trip,
      date: params.date,
      mealSelections: params.mealSelections,
      bookings: params.bookings,
      adjustments: listDayAdjustments(params.dayChanges, params.date),
    }),
  );
}

function toClock(minutes: number): number {
  return ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

function toItineraryStop(params: {
  readonly planned: ItineraryStop;
  readonly scheduled: ScheduledStop;
  readonly next: ScheduledStop | undefined;
}): ItineraryStop {
  const { planned, scheduled, next } = params;
  const leg = scheduled.transferToNext;
  const from = scheduled.stop.coordinates;
  const to = next?.stop.coordinates;
  return {
    ...planned,
    startTime: toClock(scheduled.start),
    endTime: toClock(scheduled.end),
    durationMinutes: scheduled.end - scheduled.start,
    transferToNext: leg.isEstimated
      ? {
          ...planned.transferToNext,
          mode: leg.mode,
          minutes: leg.minutes,
          distanceMeters:
            from === undefined || to === undefined ? 0 : estimateTransferDistanceMeters(from, to),
          detail: undefined,
          isEstimated: true,
        }
      : planned.transferToNext,
  };
}

function adjustDay(trip: Trip, params: TripDecisions & { readonly date: IsoDate }) {
  const plannedById = new Map(
    trip.itinerary
      .filter((stop) => stop.date === params.date)
      .map((stop) => [getStopId(stop), stop]),
  );
  const { scheduledStops } = rescheduleTripDay(trip, params);
  return scheduledStops.flatMap((scheduled, index) => {
    const planned = plannedById.get(scheduled.stop.stopId);
    return planned === undefined
      ? []
      : [toItineraryStop({ planned, scheduled, next: scheduledStops[index + 1] })];
  });
}

/**
 * The trip as it will really go: every day rescheduled around bookings with a
 * time and the travellers' day changes, without the stops they skipped. The
 * screens show this one; the plan itself stays as it was imported.
 */
export function adjustTripItinerary(trip: Trip, decisions: TripDecisions): Trip {
  const dates = [...new Set(trip.itinerary.map((stop) => stop.date))];
  return {
    ...trip,
    itinerary: dates.flatMap((date) => adjustDay(trip, { ...decisions, date })),
  };
}
