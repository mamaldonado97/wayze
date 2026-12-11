import {
  buildDayScheduleInput,
  listDayAdjustments,
  MIN_MEAL_MINUTES,
  summarizeDayAdjustments,
  type TripDecisions,
} from '../../../domain/replanning';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import { findStopById, type Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';

/** One line of «Cambios en este día». */
export interface DayChangeRow {
  readonly key: string;
  readonly label: string;
  readonly detail: string;
  /** Set for a skipped stop: it can be brought back. */
  readonly restore: { readonly stopId: string; readonly label: string } | undefined;
}

export interface DayChangesView {
  readonly rows: readonly DayChangeRow[];
  /** Whether the travellers changed the day, so «Volver al plan original» has something to undo. */
  readonly hasDayChanges: boolean;
}

interface DayChangesParams {
  readonly plannedTrip: Trip;
  readonly date: IsoDate;
  readonly decisions: TripDecisions;
}

function titleOf(trip: Trip, stopId: string): string {
  return findStopById(trip, stopId)?.title ?? stopId;
}

/** Stops a booking fixes at a time other than the plan's. */
function listBookingRows({ plannedTrip, date, decisions }: DayChangesParams): DayChangeRow[] {
  // Not `...decisions`: the screens pass the whole current trip, whose `trip` is the adjusted one.
  const input = buildDayScheduleInput({
    trip: plannedTrip,
    date,
    mealSelections: decisions.mealSelections,
    bookings: decisions.bookings,
    adjustments: [],
  });
  const { givenUpStartByStopId } = listDayDecisions({ date, decisions });
  return input.stops.flatMap((stop) => {
    const fixedStart = input.fixedStartByStopId.get(stop.stopId);
    return stop.kind === 'arrival' ||
      fixedStart === undefined ||
      fixedStart === stop.plannedStart ||
      fixedStart === givenUpStartByStopId.get(stop.stopId)
      ? []
      : [
          {
            key: `booking-${stop.stopId}`,
            label: es.replanning.changes.booking(
              titleOf(plannedTrip, stop.stopId),
              formatTimeOfDay(fixedStart),
            ),
            detail: es.replanning.changes.bookingDetail,
            restore: undefined,
          },
        ];
  });
}

function listDayDecisions({ date, decisions }: Pick<DayChangesParams, 'date' | 'decisions'>) {
  return summarizeDayAdjustments(listDayAdjustments(decisions.dayChanges, date));
}

/** The booked stops the travellers gave up, while the booking keeps that time. */
function listGivenUpRows({ plannedTrip, date, decisions }: DayChangesParams): DayChangeRow[] {
  const { fixedStartByStopId } = buildDayScheduleInput({
    trip: plannedTrip,
    date,
    mealSelections: decisions.mealSelections,
    bookings: decisions.bookings,
    adjustments: [],
  });
  return [...listDayDecisions({ date, decisions }).givenUpStartByStopId].flatMap(
    ([stopId, fixedStart]) =>
      fixedStartByStopId.get(stopId) === fixedStart
        ? [buildSkippedRow(stopId, titleOf(plannedTrip, stopId))]
        : [],
  );
}

function buildSkippedRow(stopId: string, title: string): DayChangeRow {
  const { changes } = es.replanning;
  return {
    key: `mode-${stopId}`,
    label: title,
    detail: changes.skippedDetail,
    restore: { stopId, label: changes.restoreLabel(title) },
  };
}

function listAdjustmentRows({ plannedTrip, date, decisions }: DayChangesParams): DayChangeRow[] {
  const summary = listDayDecisions({ date, decisions });
  const { changes } = es.replanning;
  const delays = [...summary.delayByStopId].map(([stopId, minutes]): DayChangeRow => ({
    key: `delay-${stopId}`,
    label: changes.delay(titleOf(plannedTrip, stopId)),
    detail: changes.delayDetail(formatDuration(minutes)),
    restore: undefined,
  }));
  const modes = [...summary.modeByStopId].flatMap(([stopId, mode]): DayChangeRow[] => {
    const title = titleOf(plannedTrip, stopId);
    if (mode === 'normal') {
      return [];
    }
    return mode === 'passingBy'
      ? [
          {
            key: `mode-${stopId}`,
            label: title,
            detail: changes.passingByDetail,
            restore: undefined,
          },
        ]
      : [buildSkippedRow(stopId, title)];
  });
  const meals = [...summary.mealMinutesByStopId].map(([stopId, minutes]): DayChangeRow => ({
    key: `meal-${stopId}`,
    label: titleOf(plannedTrip, stopId),
    detail: changes.mealDetail(formatDuration(Math.max(MIN_MEAL_MINUTES, minutes))),
    restore: undefined,
  }));
  return [...delays, ...modes, ...meals];
}

/**
 * «Cambios en este día», after the last stop: what moved the day away from
 * the plan, or `undefined` when nothing did and the card is not shown.
 */
export function buildDayChangesView(params: DayChangesParams): DayChangesView | undefined {
  const rows = [
    ...listBookingRows(params),
    ...listAdjustmentRows(params),
    ...listGivenUpRows(params),
  ];
  return rows.length === 0
    ? undefined
    : { rows, hasDayChanges: (params.decisions.dayChanges[params.date]?.length ?? 0) > 0 };
}
