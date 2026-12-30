import { formatTimeOfDay, MINUTES_PER_HOUR, type IsoDate } from '../../../../domain/schedule';
import type { Trip, TripPace } from '../../../../domain/trip';
import { PLAN_CORRECTION_FORMAT } from '../../../../schema';
import { es } from '../../../../shared/i18n';
import {
  buildItineraryTimelines,
  type RowedTimelineEntry,
} from '../businessRules/itineraryTimeline';

const labels = es.importValidation.idleGapsRequest;

/** Hours in which having nothing planned is noticed; later on, resting is a plan. */
const DAYTIME_START_MINUTES = 10 * MINUTES_PER_HOUR;
const DAYTIME_END_MINUTES = 20 * MINUTES_PER_HOUR;

/** From how long a free stretch is worth mentioning: a relaxed trip leaves more on purpose. */
const MINIMUM_GAP_MINUTES: Readonly<Record<TripPace, number>> = {
  relaxed: 4 * MINUTES_PER_HOUR,
  normal: 3 * MINUTES_PER_HOUR,
  active: 3 * MINUTES_PER_HOUR,
};

/** A stretch of a day with nothing planned, once the previous transfer is over. */
export interface IdleGap {
  readonly date: IsoDate;
  readonly startMinutes: number;
  readonly endMinutes: number;
}

function listDayGaps(timeline: readonly RowedTimelineEntry[], trip: Trip): IdleGap[] {
  const firstStop = timeline[0]?.stop.stop;
  const lastEntry = timeline.at(-1);
  if (firstStop === undefined || lastEntry === undefined) {
    return [];
  }
  const { date } = firstStop;
  // Before arriving and after leaving there is nothing to fill.
  const opensDay = firstStop.kind !== 'arrival';
  const closesDay = lastEntry.stop.stop.kind !== 'departure';
  const gaps = timeline.map((entry, index) => ({
    startMinutes: entry.earliestStartMinutes ?? DAYTIME_START_MINUTES,
    endMinutes: index === 0 && !opensDay ? DAYTIME_START_MINUTES : entry.startMinutes,
  }));
  if (closesDay) {
    gaps.push({
      startMinutes: lastEntry.endMinutes + lastEntry.stop.transferMinutes,
      endMinutes: DAYTIME_END_MINUTES,
    });
  }
  return gaps
    .map((gap) => ({
      date,
      startMinutes: Math.max(gap.startMinutes, DAYTIME_START_MINUTES),
      endMinutes: Math.min(gap.endMinutes, DAYTIME_END_MINUTES),
    }))
    .filter((gap) => gap.endMinutes - gap.startMinutes >= MINIMUM_GAP_MINUTES[trip.overview.pace]);
}

/**
 * The long stretches of daytime the AI left empty. They are never an error: a
 * quiet day may be on purpose. `restDates` are the days asked to be left free.
 */
export function findIdleGaps(trip: Trip, restDates: readonly IsoDate[]): IdleGap[] {
  return buildItineraryTimelines(trip.itinerary)
    .flatMap((timeline) => listDayGaps(timeline, trip))
    .filter((gap) => !restDates.includes(gap.date));
}

/** Text that asks the AI to fill the gaps, sent back as a correction of the plan. */
export function buildIdleGapsMessage(gaps: readonly IdleGap[]): string {
  return [
    labels.intro,
    '',
    ...gaps.map((gap) =>
      labels.gap(gap.date, formatTimeOfDay(gap.startMinutes), formatTimeOfDay(gap.endMinutes)),
    ),
    '',
    labels.closing(PLAN_CORRECTION_FORMAT),
  ].join('\n');
}
