import {
  buildDayScheduleInput,
  listDayAdjustments,
  rescheduleDay,
  type DayAdjustment,
  type DayScheduleResult,
  type ScheduledStop,
  type TripDecisions,
} from '../../../domain/replanning';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import { findStopById, listReservations, type Bookings, type Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import type { Fact } from '../../../shared/ui';
import { describeAnchor } from './anchorName';
import { listStopClosureWarnings, type RemovableStop, type StopWarning } from './closureWarnings';

export type PreviewWarning = StopWarning;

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
  /** The closed visits taken off the day, not saved yet either. */
  readonly removedStops: readonly RemovableStop[];
}

interface PreviewParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: TripDecisions;
  readonly reservationId: string;
  readonly time: string;
  readonly note: string | undefined;
  /** Closed visits to take off the day along with saving the booking. */
  readonly removedStopIds?: readonly string[];
}

function describeShift(minutes: number): string {
  return es.replanning.preview.shift(formatDuration(Math.abs(minutes)), minutes > 0);
}

function listStopWarnings(
  params: PreviewParams & { readonly schedule: DayScheduleResult },
  stopId: string,
): PreviewWarning[] {
  const { plannedTrip, schedule } = params;
  const missed = schedule.deficits
    .filter((deficit) => deficit.anchorStopId === stopId)
    .map((deficit) => ({
      text: es.replanning.preview.misses(
        describeAnchor(plannedTrip, stopId),
        formatDuration(deficit.minutes),
      ),
      link: undefined,
    }));
  return [...listStopClosureWarnings(params, stopId), ...missed];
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
  readonly removals: readonly DayAdjustment[];
}): DayScheduleResult {
  const { plannedTrip, decisions } = params.preview;
  return rescheduleDay(
    buildDayScheduleInput({
      trip: plannedTrip,
      date: params.date,
      mealSelections: decisions.mealSelections,
      bookings: params.bookings,
      adjustments: [...listDayAdjustments(decisions.dayChanges, params.date), ...params.removals],
    }),
  );
}

/** The adjustments that take visits off a day. */
export function buildRemovalAdjustments(stopIds: readonly string[]): DayAdjustment[] {
  return stopIds.map((stopId) => ({ kind: 'stopMode', stopId, mode: 'skipped' }));
}

/**
 * «Así quedaría el día»: the day of a booking if it is saved at `time`,
 * against the day without a time for it, so that changing the time of a
 * booking already saved still shows what moves from the plan. Nothing is
 * saved. `undefined` when the reservation is not on the itinerary any more.
 */
export function buildBookingPreviewView(params: PreviewParams): BookingPreviewView | undefined {
  const { plannedTrip, decisions, reservationId, removedStopIds = [] } = params;
  const date = listReservations(plannedTrip).find(
    (reservation) => reservation.reservationId === reservationId,
  )?.date;
  if (date === undefined) {
    return undefined;
  }
  const otherBookings = Object.fromEntries(
    Object.entries(decisions.bookings).filter(([bookingId]) => bookingId !== reservationId),
  );
  const before = rescheduleWithBookings({
    preview: params,
    date,
    bookings: otherBookings,
    removals: [],
  });
  const schedule = rescheduleWithBookings({
    preview: params,
    date,
    bookings: { ...otherBookings, [reservationId]: { time: params.time, note: params.note } },
    removals: buildRemovalAdjustments(removedStopIds),
  });
  const rows = buildRows({ ...params, schedule, before });
  return {
    date,
    facts: buildFacts(rows, schedule),
    rows,
    removedStops: removedStopIds.map((stopId) => ({
      stopId,
      title: findStopById(plannedTrip, stopId)?.title ?? stopId,
    })),
  };
}
