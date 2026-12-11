import {
  buildDayScheduleInput,
  getDelayContext,
  listDayAdjustments,
  rescheduleDay,
  withMealClosingLimits,
  type DayScheduleInput,
  type TripDecisions,
} from '../../../domain/replanning';
import type { IsoDate } from '../../../domain/schedule';
import type { Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { describeDeficitAnchor } from './anchorName';
import { listClosureWarningsAfter, type StopWarning } from './closureWarnings';
import { findDeficitAfter } from './adjustItineraryView';

export interface DayDeficitView {
  /** «No llegáis a la salida al aeropuerto: faltan 5 min.» */
  readonly title: string;
  /** The other fixed times missed («Tampoco llegáis a…»), one sentence each. */
  readonly alsoMissed: readonly string[];
  readonly detail: string;
  /** «Ajustar itinerario» for this deficit, without any delay. */
  readonly adjustLink: string;
}

interface DayDeficitParams {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly date: IsoDate;
  readonly decisions: TripDecisions;
  /** Set only on the day of the trip that is today: what is done cannot be skipped any more. */
  readonly today: { readonly now: Date; readonly visitedStopIds: readonly string[] } | undefined;
}

function findStopUnderWay(
  params: DayDeficitParams & { readonly today: NonNullable<DayDeficitParams['today']> },
  input: DayScheduleInput,
): string | undefined {
  const context = getDelayContext({
    scheduledStops: rescheduleDay(input).scheduledStops,
    date: params.date,
    now: params.today.now,
    timeZone: params.plannedTrip.overview.timeZone,
    visitedStopIds: params.today.visitedStopIds,
  });
  return context?.isUnderWay === true ? context.stop.stop.stopId : undefined;
}

/** The day as it stands, with each meal due to end before its restaurant closes. */
function buildDayInput(params: DayDeficitParams): DayScheduleInput {
  return withMealClosingLimits(
    buildDayScheduleInput({
      trip: params.plannedTrip,
      date: params.date,
      mealSelections: params.decisions.mealSelections,
      bookings: params.decisions.bookings,
      adjustments: listDayAdjustments(params.decisions.dayChanges, params.date),
    }),
  );
}

function findStartStopId(params: DayDeficitParams, input: DayScheduleInput): string | undefined {
  return params.today === undefined
    ? undefined
    : findStopUnderWay({ ...params, today: params.today }, input);
}

/**
 * A fixed time the day as it stands no longer reaches, for example because a
 * booking moved a visit: the day screen warns and offers «Ajustar itinerario».
 * Today it only looks past the stop under way. `undefined` when the day fits.
 */
export function buildDayDeficitView(params: DayDeficitParams): DayDeficitView | undefined {
  const { plannedTrip, date } = params;
  const input = buildDayInput(params);
  const fromStopId = findStartStopId(params, input);
  const found = findDeficitAfter({ input, fromStopId });
  if (found === undefined) {
    return undefined;
  }
  const { deficit, laterDeficits } = found;
  const nameAnchor = (stopId: string) =>
    describeDeficitAnchor({
      trip: plannedTrip,
      input,
      mealSelections: params.decisions.mealSelections,
      stopId,
    });
  return {
    title: es.replanning.deficit.title(
      nameAnchor(deficit.anchorStopId),
      formatDuration(deficit.minutes),
    ),
    alsoMissed: laterDeficits.map((later) =>
      es.replanning.deficit.alsoMissed(
        nameAnchor(later.anchorStopId),
        formatDuration(later.minutes),
      ),
    ),
    detail: es.replanning.deficit.detail,
    adjustLink: routes.adjustItinerary(params.tripId, { date, fromStopId, minutes: 0 }),
  };
}

/**
 * Places the day as it stands reaches when they are closed, for example the
 * restaurant after a long delay. Today it only looks past the stop under way.
 */
export function buildDayClosureWarnings(params: DayDeficitParams): StopWarning[] {
  const input = buildDayInput(params);
  return listClosureWarningsAfter({
    ...params,
    schedule: rescheduleDay(input),
    afterStopId: findStartStopId(params, input),
  });
}
