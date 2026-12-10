import {
  buildDayScheduleInput,
  listDayAdjustments,
  rescheduleDay,
  type DayScheduleResult,
  type ScheduledStop,
  type TripDecisions,
} from '../../../domain/replanning';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import {
  findRestaurant,
  findStopById,
  getSelectedMealOptionId,
  listReservations,
  type Bookings,
  type Trip,
} from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import type { Fact } from '../../../shared/ui';
import { describeAnchor } from './anchorName';

export interface PreviewWarning {
  readonly text: string;
  readonly link: { readonly to: string; readonly label: string } | undefined;
}

export type PreviewRow =
  | { readonly kind: 'freeTime'; readonly key: string; readonly label: string }
  | {
      readonly kind: 'stop';
      readonly key: string;
      readonly time: string;
      /** The time it has now, when the booking moves it. */
      readonly previousTime: string | undefined;
      readonly title: string;
      readonly fixedLabel: string | undefined;
      readonly change: string;
      readonly warnings: readonly PreviewWarning[];
    };

export interface BookingPreviewView {
  readonly date: IsoDate;
  readonly facts: readonly Fact[];
  readonly rows: readonly PreviewRow[];
}

interface PreviewParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: TripDecisions;
  readonly reservationId: string;
  readonly time: string;
  readonly note: string | undefined;
}

function describeShift(minutes: number): string {
  return es.replanning.preview.shift(formatDuration(Math.abs(minutes)), minutes > 0);
}

function listMealWarnings(
  params: PreviewParams & { readonly schedule: DayScheduleResult },
  stopId: string,
): PreviewWarning[] {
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

function listStopWarnings(
  params: PreviewParams & { readonly schedule: DayScheduleResult },
  stopId: string,
): PreviewWarning[] {
  const { plannedTrip, schedule } = params;
  const title = findStopById(plannedTrip, stopId)?.title ?? stopId;
  const closed = schedule.openingHourWarningStopIds.includes(stopId)
    ? [{ text: es.replanning.preview.closedVisit(title), link: undefined }]
    : [];
  const missed = schedule.deficits
    .filter((deficit) => deficit.anchorStopId === stopId)
    .map((deficit) => ({
      text: es.replanning.preview.misses(
        describeAnchor(plannedTrip, stopId),
        formatDuration(deficit.minutes),
      ),
      link: undefined,
    }));
  return [...listMealWarnings(params, stopId), ...closed, ...missed];
}

function describeFixed(params: PreviewParams, scheduled: ScheduledStop): string | undefined {
  if (!scheduled.isAnchor) {
    return undefined;
  }
  const stop = findStopById(params.plannedTrip, scheduled.stop.stopId);
  const isThisBooking =
    stop !== undefined &&
    (stop.refId === params.reservationId || stop.mealOptionIds.includes(params.reservationId));
  return isThisBooking
    ? es.reservations.bookedAt(formatTimeOfDay(scheduled.start))
    : es.replanning.preview.fixedTime;
}

function buildRows(
  params: PreviewParams & {
    readonly schedule: DayScheduleResult;
    readonly before: DayScheduleResult;
  },
): PreviewRow[] {
  const { schedule, before, plannedTrip } = params;
  const startsBefore = new Map(
    before.scheduledStops.map((entry) => [entry.stop.stopId, entry.start]),
  );
  return schedule.scheduledStops.flatMap((scheduled): PreviewRow[] => {
    const { stopId } = scheduled.stop;
    const gap = schedule.freeGaps.find((candidate) => candidate.beforeStopId === stopId);
    const previousStart = startsBefore.get(stopId);
    const shift = previousStart === undefined ? 0 : scheduled.start - previousStart;
    const stopRow: PreviewRow = {
      kind: 'stop',
      key: stopId,
      time: formatTimeOfDay(scheduled.start),
      previousTime:
        shift === 0 || previousStart === undefined ? undefined : formatTimeOfDay(previousStart),
      title: findStopById(plannedTrip, stopId)?.title ?? stopId,
      fixedLabel: describeFixed(params, scheduled),
      change: shift === 0 ? es.replanning.preview.unchanged : describeShift(shift),
      warnings: listStopWarnings(params, stopId),
    };
    return gap === undefined
      ? [stopRow]
      : [
          {
            kind: 'freeTime',
            key: `gap-${stopId}`,
            label: es.replanning.preview.freeTime(formatDuration(gap.minutes)),
          },
          stopRow,
        ];
  });
}

function buildFacts(rows: readonly PreviewRow[], schedule: DayScheduleResult): Fact[] {
  const stopRows = rows.filter((row) => row.kind === 'stop');
  const moved = schedule.scheduledStops.filter(
    (scheduled, index) => !scheduled.isAnchor && stopRows[index]?.previousTime !== undefined,
  );
  const shifts = new Set(
    stopRows.filter((row) => row.previousTime !== undefined).map((row) => row.change),
  );
  const { facts, movedValue } = es.replanning.preview;
  return [
    {
      label: facts.fixed,
      value: String(schedule.scheduledStops.filter((scheduled) => scheduled.isAnchor).length),
    },
    {
      label: facts.moved,
      value: movedValue(moved.length, shifts.size === 1 ? [...shifts][0] : undefined),
    },
    {
      label: facts.warnings,
      value: String(stopRows.reduce((count, row) => count + row.warnings.length, 0)),
    },
  ];
}

function rescheduleWithBookings(params: {
  readonly preview: PreviewParams;
  readonly date: IsoDate;
  readonly bookings: Bookings;
}): DayScheduleResult {
  const { plannedTrip, decisions } = params.preview;
  return rescheduleDay(
    buildDayScheduleInput({
      trip: plannedTrip,
      date: params.date,
      mealSelections: decisions.mealSelections,
      bookings: params.bookings,
      adjustments: listDayAdjustments(decisions.dayChanges, params.date),
    }),
  );
}

/**
 * «Así quedaría el día»: the day of a booking if it is saved at `time`,
 * against the day without a time for it, so that changing the time of a
 * booking already saved still shows what moves from the plan. Nothing is
 * saved. `undefined` when the reservation is not on the itinerary any more.
 */
export function buildBookingPreviewView(params: PreviewParams): BookingPreviewView | undefined {
  const { plannedTrip, decisions, reservationId } = params;
  const date = listReservations(plannedTrip).find(
    (reservation) => reservation.reservationId === reservationId,
  )?.date;
  if (date === undefined) {
    return undefined;
  }
  const otherBookings = Object.fromEntries(
    Object.entries(decisions.bookings).filter(([bookingId]) => bookingId !== reservationId),
  );
  const before = rescheduleWithBookings({ preview: params, date, bookings: otherBookings });
  const schedule = rescheduleWithBookings({
    preview: params,
    date,
    bookings: { ...otherBookings, [reservationId]: { time: params.time, note: params.note } },
  });
  const rows = buildRows({ ...params, schedule, before });
  return { date, facts: buildFacts(rows, schedule), rows };
}
