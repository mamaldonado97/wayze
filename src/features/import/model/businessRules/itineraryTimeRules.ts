import { formatTimeOfDay } from '../../../../domain/schedule';
import { es } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';
import type { RowedTimelineEntry } from './itineraryTimeline';

const { messages, expected } = es.importValidation;

function checkChaining(
  entry: RowedTimelineEntry,
  previous: RowedTimelineEntry | undefined,
): ValidationIssue[] {
  const earliestStart = entry.earliestStartMinutes;
  if (
    previous === undefined ||
    earliestStart === undefined ||
    entry.startMinutes >= earliestStart
  ) {
    return [];
  }
  const earliestText = formatTimeOfDay(earliestStart);
  return [
    createIssue({
      code: 'TIME_CHAINING_VIOLATION',
      section: 'itinerario',
      rowNumber: entry.stop.rowNumber,
      column: 'hora_inicio',
      receivedValue: formatTimeOfDay(entry.stop.startTime),
      expectedDescription: expected.earliestTime(earliestText),
      message: messages.timeChainingViolation({
        title: entry.stop.stop.title,
        startTime: formatTimeOfDay(entry.stop.startTime),
        previousTitle: previous.stop.stop.title,
        previousEndTime: formatTimeOfDay(previous.endMinutes),
        transferMinutes: previous.stop.transferMinutes,
        earliestStartTime: earliestText,
      }),
    }),
  ];
}

/** Each stop with a fixed time starts after the previous one plus its transfer. */
export function validateItineraryTimes(
  timelines: readonly (readonly RowedTimelineEntry[])[],
): ValidationIssue[] {
  return timelines.flatMap((timeline) =>
    timeline.flatMap((entry, index) => checkChaining(entry, timeline[index - 1])),
  );
}
