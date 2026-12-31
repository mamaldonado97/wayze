import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { getStopId, type Trip } from '../src/domain/trip';
import { validatePlanValue } from '../src/features/import';
import { buildDayMapView } from '../src/features/map/model/dayMapView';
import { buildTripPrompt } from '../src/features/planner';
import { serializeTripRequest, toTripRequest, tripRequestSchema } from '../src/schema';
import { loadV4Plan, loadV4RequestValue, type JsonObject } from './fixtures/v4Fixture';

// Positions in the valid Lisbon plan.
const ARRIVAL_STOP = { day: 0, stop: 0 };
const DEPARTURE_STOP = { day: 2, stop: 8 };
// The transfer from the LX Factory to lunch, by tram in the plan.
const EXCURSION_STOP = { day: 2, stop: 1 };
const AIRPORT_FIELDS = [
  'llegada_terminal',
  'llegada_lat',
  'llegada_lng',
  'salida_terminal',
  'salida_lat',
  'salida_lng',
];

/** The Lisbon form, travelling by car: same dates and times, no airports. */
function loadCarRequestValue(): JsonObject {
  const request = loadV4RequestValue();
  request.medio_transporte = 'coche';
  Reflect.deleteProperty(request, 'llegada_aeropuerto');
  Reflect.deleteProperty(request, 'salida_aeropuerto');
  return request;
}

interface StopChanges {
  readonly arrivalReference?: string;
  readonly departureStart?: string;
}

function getStop(plan: JsonObject, position: { day: number; stop: number }): JsonObject {
  const days = plan.dias as { paradas: JsonObject[] }[];
  const stop = days[position.day]?.paradas[position.stop];
  if (stop === undefined) {
    throw new Error('The Lisbon fixture changed');
  }
  return stop;
}

/** The Lisbon plan as the AI would write it for a trip by car. */
function loadCarPlan({ arrivalReference = 'ALOJAMIENTO', departureStart }: StopChanges = {}) {
  const plan = loadV4Plan();
  const trip = plan.viaje as JsonObject;
  for (const field of AIRPORT_FIELDS) {
    Reflect.deleteProperty(trip, field);
  }
  getStop(plan, ARRIVAL_STOP).ref_id = arrivalReference;
  const departure = getStop(plan, DEPARTURE_STOP);
  departure.ref_id = 'ALOJAMIENTO';
  departure.hora_inicio = departureStart ?? null;
  return plan;
}

function validateCarTrip(changes: StopChanges = {}) {
  return validatePlanValue({
    request: tripRequestSchema.parse(loadCarRequestValue()),
    plan: loadCarPlan(changes),
  });
}

function requireTrip(trip: Trip | undefined): Trip {
  if (trip === undefined) {
    throw new Error('The car trip did not validate');
  }
  return trip;
}

describe('the trip request', () => {
  it('reads a request saved before travelling by car existed as a trip by plane', () => {
    const request = toTripRequest(tripRequestSchema.parse(loadV4RequestValue()));
    expect(request.travel).toMatchObject({
      mode: 'flight',
      departure: { airport: 'Aeropuerto Humberto Delgado (LIS)' },
    });
  });

  it('needs both airports by plane, and none by car', () => {
    const withoutAirport = loadV4RequestValue();
    Reflect.deleteProperty(withoutAirport, 'salida_aeropuerto');
    expect(tripRequestSchema.safeParse(withoutAirport).success).toBe(false);
    expect(tripRequestSchema.safeParse(loadCarRequestValue()).success).toBe(true);
  });

  it('saves a trip by car and reads it back the same', () => {
    const request = toTripRequest(tripRequestSchema.parse(loadCarRequestValue()));
    expect(request.travel.mode).toBe('car');
    const saved = serializeTripRequest(request);
    expect(saved).toMatchObject({
      medio_transporte: 'coche',
      llegada_aeropuerto: null,
      salida_aeropuerto: null,
    });
    expect(toTripRequest(tripRequestSchema.parse(saved))).toEqual(request);
  });
});

describe('a plan for a trip by car', () => {
  it('arrives at and leaves from the accommodation, with no issues', () => {
    const report = validatePlanValue({
      request: tripRequestSchema.parse(loadCarRequestValue()),
      plan: loadCarPlan(),
    });
    expect(report.issues).toEqual([]);
    const trip = requireTrip(report.trip);
    expect(trip.overview.travel).toEqual({
      mode: 'car',
      arrival: { dateTime: { date: '2026-12-11', minutesOfDay: 23 * 60 + 55 } },
      departure: { dateTime: { date: '2026-12-13', minutesOfDay: 21 * 60 + 45 } },
    });
    // The arrival stop starts at the arrival time, as a flight's would.
    expect(trip.itinerary[0]?.startTime).toBe(23 * 60 + 55);
  });

  it('takes an airport written out of habit as the accommodation', () => {
    const report = validateCarTrip({ arrivalReference: 'AEROPUERTO_LLEGADA' });
    expect(report.issues).toEqual([]);
    expect(report.trip?.itinerary[0]?.refId).toBe('ALOJAMIENTO');
  });

  it('needs no airport buffer: leaving at the departure time is in time', () => {
    expect(validateCarTrip({ departureStart: '21:45' }).issues).toEqual([]);
    const [issue] = validateCarTrip({ departureStart: '22:00' }).issues;
    expect(issue).toMatchObject({
      code: 'DEPARTURE_TOO_LATE',
      message: expect.stringContaining('salir del alojamiento como tarde a las 21:45') as string,
    });
  });

  it('starts and ends the arrival and departure days at the accommodation on the map', () => {
    const trip = requireTrip(validateCarTrip().trip);
    const viewOf = (date: string) =>
      buildDayMapView({ trip, tripId: 'lisboa', date: date as IsoDate, selections: {} });
    const arrivalDay = viewOf('2026-12-11').points;
    expect(arrivalDay.map((point) => [point.marker, point.title])).toEqual([
      ['accommodation', 'Alojamiento'],
      ['accommodation', 'Alojamiento'],
    ]);
    const departureDay = viewOf('2026-12-13').points;
    expect(departureDay.some((point) => point.marker === 'airport')).toBe(false);
    expect(departureDay.at(-1)).toMatchObject({
      marker: 'accommodation',
      coordinates: trip.overview.accommodationCoordinates,
    });
    // The whole last day is walkable now: from the accommodation and back to it.
    expect(viewOf('2026-12-13').routes.map((route) => route.kind)).toContain('fullDay');
  });
});

describe('going between stops by car', () => {
  const LAST_DAY = '2026-12-13' as IsoDate;

  function loadTripWithExcursion(transferMode: string): Trip {
    const plan = loadCarPlan();
    getStop(plan, EXCURSION_STOP).traslado_modo = transferMode;
    const request = tripRequestSchema.parse(loadCarRequestValue());
    const report = validatePlanValue({ request, plan });
    expect(report.issues).toEqual([]);
    return requireTrip(report.trip);
  }

  it('is accepted, also when the AI writes "en coche"', () => {
    for (const written of ['coche', 'En coche']) {
      const stop = loadTripWithExcursion(written).itinerary.find(
        (candidate) => getStopId(candidate) === '3-2',
      );
      expect(stop?.transferToNext.mode).toBe('car');
    }
  });

  it('drives the part of the day with a leg by car, and walks the other', () => {
    const { routes } = buildDayMapView({
      trip: loadTripWithExcursion('coche'),
      tripId: 'lisboa',
      date: LAST_DAY,
      selections: {},
    });
    const byKind = new Map(routes.map((route) => [route.kind, route]));
    expect(byKind.get('morning')?.url).toContain('travelmode=driving');
    expect(byKind.get('morning')?.description).toMatch(/ · en coche$/);
    expect(byKind.get('afternoon')?.url).toContain('travelmode=walking');
    expect(byKind.get('afternoon')?.description).not.toContain('en coche');
  });
});

describe('the prompt for a trip by car', () => {
  const prompt = buildTripPrompt(toTripRequest(tripRequestSchema.parse(loadCarRequestValue())));

  it('is fixed by a snapshot, so any change to what the AI reads is reviewed', () => {
    expect(prompt).toMatchSnapshot();
  });

  it('offers the car between stops, which a trip by plane does not', () => {
    const flightPrompt = buildTripPrompt(
      toTripRequest(tripRequestSchema.parse(loadV4RequestValue())),
    );
    expect(prompt).toContain('taxi/VTC, coche, ninguno');
    expect(prompt).toContain('cada día termina con el coche de vuelta en el alojamiento');
    expect(flightPrompt).toContain('taxi/VTC, ninguno');
    expect(flightPrompt).not.toContain('coche');
  });

  it('asks about parking instead of airports and luggage', () => {
    expect(prompt).toContain('- Medio de transporte: coche');
    expect(prompt).toContain('- Llegada al alojamiento: 2026-12-11 23:55');
    expect(prompt).toContain('tienen como ref_id ALOJAMIENTO');
    expect(prompt).toContain('dónde aparcar cerca del alojamiento');
    expect(prompt).toContain('En la llegada tampoco la escribas: toma la hora de llegada');
    expect(prompt).not.toContain('Equipaje');
    expect(prompt).not.toContain('min antes de la salida del vuelo');
    for (const field of AIRPORT_FIELDS) {
      expect(prompt).not.toContain(`- ${field}`);
    }
  });
});
