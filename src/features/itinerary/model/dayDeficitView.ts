import {
  buildDayScheduleInput,
  getDelayContext,
  listDayAdjustments,
  rescheduleDay,
  type DayScheduleInput,
  type TripDecisions,
} from '../../../domain/replanning';
import type { IsoDate } from '../../../domain/schedule';
import type { Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { describeAnchor } from './anchorName';
import { findDeficitAfter } from './adjustItineraryView';

export interface DayDeficitView {
  /** «No llegáis a la salida al aeropuerto: faltan 5 min.» */
  readonly title: string;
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

/**
 * A fixed time the day as it stands no longer reaches, for example because a
 * booking moved a visit: the day screen warns and offers «Ajustar itinerario».
 * Today it only looks past the stop under way. `undefined` when the day fits.
 */
export function buildDayDeficitView(params: DayDeficitParams): DayDeficitView | undefined {
  const { plannedTrip, decisions, date } = params;
  const input = buildDayScheduleInput({
    trip: plannedTrip,
    date,
    mealSelections: decisions.mealSelections,
    bookings: decisions.bookings,
    adjustments: listDayAdjustments(decisions.dayChanges, date),
  });
  const fromStopId =
    params.today === undefined
      ? undefined
      : findStopUnderWay({ ...params, today: params.today }, input);
  const found = findDeficitAfter({ input, fromStopId });
  if (found === undefined) {
    return undefined;
  }
  const { deficit } = found;
  return {
    title: es.replanning.deficit.title(
      describeAnchor(plannedTrip, deficit.anchorStopId),
      formatDuration(deficit.minutes),
    ),
    detail: es.replanning.deficit.detail,
    adjustLink: routes.adjustItinerary(params.tripId, { date, fromStopId, minutes: 0 }),
  };
}
