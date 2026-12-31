import { describe, expect, it } from 'vitest';
import { buildTripDocumentText, parseStoredTrip } from '../src/features/import';
import { loadV4Plan, loadV4RequestValue, type JsonObject } from './fixtures/v4Fixture';

/** The Lisbon trip, leaving for the airport later: the flight is at 21:45. */
function readTripAtAirport(startTime: string, requestChanges: JsonObject) {
  const plan = loadV4Plan();
  const days = plan.dias as { paradas: JsonObject[] }[];
  const departure = days.at(-1)?.paradas.at(-1);
  if (departure === undefined) {
    throw new Error('The Lisbon fixture has no departure');
  }
  departure.hora_inicio = startTime;
  return parseStoredTrip(
    buildTripDocumentText({ request: { ...loadV4RequestValue(), ...requestChanges }, plan }),
  );
}

describe('the airport rule of a saved trip', () => {
  it('still opens a trip planned with the former 90 minutes', () => {
    expect(readTripAtAirport('20:15', {})?.overview.travel).toMatchObject({
      airportBufferMinutes: 90,
    });
  });

  it('asks a new trip for two hours', () => {
    expect(readTripAtAirport('19:45', { control_pasaportes: false })).toBeDefined();
    expect(readTripAtAirport('20:15', { control_pasaportes: false })).toBeUndefined();
  });

  it('asks for three with passport control', () => {
    expect(readTripAtAirport('19:45', { control_pasaportes: true })).toBeUndefined();
  });
});
