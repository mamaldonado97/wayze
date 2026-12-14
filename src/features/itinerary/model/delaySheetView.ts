import {
  buildDayScheduleInput,
  getDelayContext,
  listDayAdjustments,
  rescheduleDay,
  rescheduleTripDay,
  summarizeDayAdjustments,
  withMealClosingLimits,
  type DayAdjustment,
  type DayScheduleInput,
  type DayScheduleResult,
  type TripDecisions,
} from '../../../domain/replanning';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import { findStopById, type StopVisitTimes, type Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { describeDeficitAnchor } from './anchorName';
import { listClosureWarningsAfter } from './closureWarnings';

/** The quick choices of «¿Cuánto retraso lleváis?», always the same so they can be learnt. */
export const DELAY_SHORTCUT_MINUTES = [10, 15, 30, 45] as const;

/** The smallest and largest delay the stepper allows. */
export const MIN_DELAY_MINUTES = 5;
export const MAX_DELAY_MINUTES = 240;

interface DelayParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: TripDecisions;
  readonly date: IsoDate;
}

/** Where the delay applies and what the clock suggests. */
export interface DelaySheetContext {
  readonly stopId: string;
  /** `false` when the delay is in getting to the first stop of the day. */
  readonly isUnderWay: boolean;
  /** «Ahora: Comida en Belém · planificada hasta las 14:50». */
  readonly where: string;
  readonly estimatedMinutes: number | undefined;
}

export function buildDelaySheetContext(
  params: DelayParams & {
    readonly now: Date;
    readonly visitedStopIds: readonly string[];
    readonly visitTimes?: StopVisitTimes | undefined;
  },
): DelaySheetContext | undefined {
  const { plannedTrip, date, now, visitedStopIds, visitTimes } = params;
  const { scheduledStops } = rescheduleTripDay(plannedTrip, { ...params.decisions, date });
  const context = getDelayContext({
    scheduledStops,
    date,
    now,
    timeZone: plannedTrip.overview.timeZone,
    visitedStopIds,
    visitTimes,
  });
  if (context === undefined) {
    return undefined;
  }
  const { stop } = context.stop;
  const title = findStopById(plannedTrip, stop.stopId)?.title ?? stop.stopId;
  return {
    stopId: stop.stopId,
    isUnderWay: context.isUnderWay,
    where: context.isUnderWay
      ? es.replanning.delay.currentStop(title, formatTimeOfDay(context.stop.end))
      : es.replanning.delay.nextStop(title, formatTimeOfDay(context.stop.start)),
    estimatedMinutes: context.estimatedMinutes,
  };
}

/** A booking at the first stop of the day, which they set off too late for: nothing before it can give way. */
export interface MissedBooking {
  /** «No llegáis a Livraria Lello» */
  readonly title: string;
  readonly detail: string;
}

/** What a delay does to the rest of the day: everything fits, or a fixed time is missed. */
export type DelayImpact = { readonly missedBooking: MissedBooking | undefined } & (
  | {
      readonly kind: 'fits';
      readonly movedCount: number;
      readonly margin: { readonly minutes: number; readonly anchor: string } | undefined;
      /** What the new times leave closed: the restaurant, a visit. */
      readonly closures: readonly string[];
    }
  | {
      readonly kind: 'misses';
      readonly minutesMissing: number;
      readonly anchor: string;
      /** The other fixed times missed («Tampoco llegáis a…»), one sentence each. */
      readonly alsoMissed: readonly string[];
    }
);

/** The delay as the adjustment the day keeps. */
export function buildDelayAdjustment(stopId: string, minutes: number): DayAdjustment {
  return { kind: 'delay', stopId, minutes };
}

function countMovedStops(before: DayScheduleResult, after: DayScheduleResult): number {
  const startsBefore = new Map(
    before.scheduledStops.map((scheduled) => [scheduled.stop.stopId, scheduled.start]),
  );
  return after.scheduledStops.filter(
    (scheduled) => startsBefore.get(scheduled.stop.stopId) !== scheduled.start,
  ).length;
}

/** The fixed times after the stop where the delay happens, in order. */
function listAnchorsAfter(schedule: DayScheduleResult, stopId: string): string[] {
  const fromIndex = schedule.scheduledStops.findIndex(
    (scheduled) => scheduled.stop.stopId === stopId,
  );
  return schedule.scheduledStops
    .slice(fromIndex + 1)
    .filter((scheduled) => scheduled.isAnchor)
    .map((scheduled) => scheduled.stop.stopId);
}

/** The booking of the first stop of the day, reached as late as the delays reported before it started. */
function findMissedBooking(
  trip: Trip,
  input: DayScheduleInput,
  stopId: string,
): MissedBooking | undefined {
  const bookedStart = input.fixedStartByStopId.get(stopId);
  const stop = findStopById(trip, stopId);
  if (bookedStart === undefined || stop === undefined || stop.kind === 'arrival') {
    return undefined;
  }
  const lateMinutes = summarizeDayAdjustments(input.adjustments).delayByStopId.get(stopId) ?? 0;
  const { missesTitle, lateForBooking } = es.replanning.delay;
  return {
    title: missesTitle(stop.title),
    detail: lateForBooking(formatTimeOfDay(bookedStart), formatDuration(lateMinutes)),
  };
}

/** Runs the day with the delay added, without saving anything. */
export function evaluateDelay(
  params: DelayParams & {
    readonly stopId: string;
    readonly minutes: number;
    /** `false` when they are late to reach the first stop, not at it. */
    readonly isUnderWay?: boolean;
  },
): DelayImpact {
  const { plannedTrip, tripId, decisions, date, stopId, minutes } = params;
  const before = rescheduleTripDay(plannedTrip, { ...decisions, date });
  // A meal has to end before its restaurant closes: pushing it past that is missing a time too.
  const afterInput = withMealClosingLimits(
    buildDayScheduleInput({
      trip: plannedTrip,
      date,
      // Not `...decisions`: the screens pass the whole current trip, whose `trip` is the adjusted one.
      mealSelections: decisions.mealSelections,
      bookings: decisions.bookings,
      adjustments: [
        ...listDayAdjustments(decisions.dayChanges, date),
        buildDelayAdjustment(stopId, minutes),
      ],
    }),
  );
  const after = rescheduleDay(afterInput);
  const missedBooking =
    params.isUnderWay === false ? findMissedBooking(plannedTrip, afterInput, stopId) : undefined;
  const nameAnchor = (anchorStopId: string) =>
    describeDeficitAnchor({
      trip: plannedTrip,
      input: afterInput,
      mealSelections: decisions.mealSelections,
      stopId: anchorStopId,
    });
  const anchorIds = listAnchorsAfter(after, stopId);
  const [deficit, ...laterDeficits] = after.deficits.filter((candidate) =>
    anchorIds.includes(candidate.anchorStopId),
  );
  if (deficit !== undefined) {
    return {
      kind: 'misses',
      missedBooking,
      minutesMissing: deficit.minutes,
      anchor: nameAnchor(deficit.anchorStopId),
      alsoMissed: laterDeficits.map((later) =>
        es.replanning.deficit.alsoMissed(
          nameAnchor(later.anchorStopId),
          formatDuration(later.minutes),
        ),
      ),
    };
  }
  const closures = listClosureWarningsAfter({
    plannedTrip,
    tripId,
    decisions,
    schedule: after,
    afterStopId: stopId,
  }).map((warning) => warning.text);
  const nextAnchorId = anchorIds[0];
  const margin = after.margins.find((candidate) => candidate.anchorStopId === nextAnchorId);
  return {
    kind: 'fits',
    missedBooking,
    movedCount: countMovedStops(before, after),
    margin:
      margin === undefined
        ? undefined
        : { minutes: margin.minutes, anchor: nameAnchor(margin.anchorStopId) },
    closures,
  };
}
