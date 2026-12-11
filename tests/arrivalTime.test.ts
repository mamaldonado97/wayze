import { describe, expect, it } from 'vitest';
import {
  buildTripDocumentText,
  parseStoredTrip,
  validateGuideText,
  validatePlanValue,
} from '../src/features/import';
import { tripRequestSchema } from '../src/schema';
import { at } from './fixtures/belemDay';
import { loadV4GuideEntries, loadV4Plan, loadV4RequestValue } from './fixtures/v4Fixture';
import type { JsonObject } from './fixtures/v4Fixture';

/** The Lisbon form landing at 21:00, and a plan whose AI says `writtenArrival` and the hotel at `hotelTime`. */
function buildInput(writtenArrival: string, hotelTime: string | null = null) {
  const request = { ...loadV4RequestValue(), llegada_fecha_hora: '2026-12-11 21:00' };
  const plan = loadV4Plan();
  const [arrivalDay] = plan.dias as { paradas: JsonObject[] }[];
  const [arrival, hotel] = arrivalDay?.paradas ?? [];
  if (arrival === undefined || hotel === undefined) {
    throw new Error('The Lisbon fixture changed');
  }
  arrival.hora_inicio = writtenArrival;
  hotel.hora_inicio = hotelTime;
  return { request, plan };
}

function validate({ request, plan }: ReturnType<typeof buildInput>) {
  return validatePlanValue({ request: tripRequestSchema.parse(request), plan });
}

const listStartTimes = (trip: ReturnType<typeof parseStoredTrip>) =>
  trip?.itinerary.slice(0, 2).map((stop) => stop.startTime);

describe('the arrival time', () => {
  it.each(['20:30', '22:15'])('is the one of the form, not the %s the AI wrote', (written) => {
    const report = validate(buildInput(written));
    expect(report.issues).toEqual([]);
    // 20 minutes at the airport and 20 by taxi.
    expect(listStartTimes(report.trip)).toEqual([at('21:00'), at('21:40')]);
  });

  it('is an error when the plan counts on landing earlier', () => {
    const report = validate(buildInput('20:00', '20:45'));
    expect(report.issues.map((issue) => issue.code)).toEqual(['TIME_CHAINING_VIOLATION']);
  });

  it('keeps open a saved trip that counts on landing earlier, also to add its guide', () => {
    const sourceText = buildTripDocumentText(buildInput('20:00', '20:45'));
    expect(listStartTimes(parseStoredTrip(sourceText))).toEqual([at('20:00'), at('20:45')]);

    const { report } = validateGuideText({
      tripSourceText: sourceText,
      text: JSON.stringify({ formato: 'wayze-guia-v4', guia: loadV4GuideEntries() }),
    });
    expect(report.trip).toBeDefined();
  });
});
