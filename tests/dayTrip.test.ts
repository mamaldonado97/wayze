import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import type { Trip } from '../src/domain/trip';
import { validatePlanValue } from '../src/features/import';
import { buildDayMapView } from '../src/features/map/model/dayMapView';
import { buildTripPrompt } from '../src/features/planner';
import { buildSummaryView } from '../src/features/summary/model/summaryView';
import { serializeTripRequest, toTripRequest, tripRequestSchema } from '../src/schema';
import { es } from '../src/shared/i18n';
import { loadV4Plan, loadV4RequestValue, type JsonObject } from './fixtures/v4Fixture';

const DAY_TRIP_DATE = '2026-12-13';
const STARTING_POINT = 'Parque de estacionamento Martim Moniz, Lisboa';
const ACCOMMODATION_FIELDS = ['aloj_lat', 'aloj_lng'];
const AIRPORT_FIELDS = [
  'llegada_terminal',
  'llegada_lat',
  'llegada_lng',
  'salida_terminal',
  'salida_lat',
  'salida_lng',
];

type TravelMode = 'avion' | 'coche';

/** The Lisbon form cut down to its last day, with no accommodation. */
function loadDayTripRequestValue(
  travelMode: TravelMode = 'avion',
  startingPoint?: string,
): JsonObject {
  const request = loadV4RequestValue();
  if (startingPoint !== undefined) {
    request.punto_llegada = startingPoint;
  }
  request.fecha_inicio = DAY_TRIP_DATE;
  request.llegada_fecha_hora = `${DAY_TRIP_DATE} 07:30`;
  request.dias_sin_actividades = [];
  request.medio_transporte = travelMode;
  Reflect.deleteProperty(request, 'aloj_direccion');
  if (travelMode === 'coche') {
    Reflect.deleteProperty(request, 'llegada_aeropuerto');
    Reflect.deleteProperty(request, 'salida_aeropuerto');
  }
  return request;
}

function removeFields(record: JsonObject, fieldNames: readonly string[]): void {
  for (const fieldName of fieldNames) {
    Reflect.deleteProperty(record, fieldName);
  }
}

interface DayTripPlanOptions {
  readonly travelMode?: TravelMode;
  /** By car, where the AI says to park; left out, the AI did not say. */
  readonly hasParkingCoordinates?: boolean;
}

/**
 * The Lisbon plan's last day as a day trip: an arrival in the morning, the
 * day's visits and the departure, and no accommodation.
 */
function loadDayTripPlan({
  travelMode = 'avion',
  hasParkingCoordinates = true,
}: DayTripPlanOptions = {}): JsonObject {
  const plan = loadV4Plan();
  const trip = plan.viaje as JsonObject;
  const days = plan.dias as { fecha: string; paradas: JsonObject[] }[];
  const lastDay = days.find((day) => day.fecha === DAY_TRIP_DATE);
  if (lastDay === undefined) {
    throw new Error('The Lisbon fixture changed');
  }
  const anchorId = travelMode === 'coche' ? 'ALOJAMIENTO' : undefined;
  const departure = lastDay.paradas.at(-1);
  if (departure !== undefined && anchorId !== undefined) {
    departure.ref_id = anchorId;
  }
  lastDay.paradas = [
    {
      tipo: 'llegada',
      ref_id: anchorId ?? 'AEROPUERTO_LLEGADA',
      titulo: 'Llegada',
      duracion_min: 30,
      traslado_modo: 'taxi/VTC',
      traslado_min: 25,
      traslado_coste_pp: 10,
    },
    ...lastDay.paradas,
  ];
  plan.dias = [lastDay];
  if (travelMode === 'coche') {
    removeFields(trip, AIRPORT_FIELDS);
  }
  if (travelMode === 'avion' || !hasParkingCoordinates) {
    removeFields(trip, ACCOMMODATION_FIELDS);
  }
  return plan;
}

function validateDayTrip(options: DayTripPlanOptions & { startingPoint?: string } = {}) {
  return validatePlanValue({
    request: tripRequestSchema.parse(
      loadDayTripRequestValue(options.travelMode, options.startingPoint),
    ),
    plan: loadDayTripPlan(options),
  });
}

/** The fixture's opening hours cover all three Lisbon dates: only errors matter here. */
function listErrors(issues: readonly { readonly severity: string }[]) {
  return issues.filter((issue) => issue.severity === 'error');
}

function requireTrip(trip: Trip | undefined): Trip {
  if (trip === undefined) {
    throw new Error('The day trip did not validate');
  }
  return trip;
}

function viewMapOf(trip: Trip) {
  return buildDayMapView({
    trip,
    tripId: 'lisboa',
    date: DAY_TRIP_DATE as IsoDate,
    selections: {},
  });
}

describe('the request of a day trip', () => {
  it('needs no accommodation on a single day, but does on longer trips', () => {
    expect(tripRequestSchema.safeParse(loadDayTripRequestValue()).success).toBe(true);
    const longerTrip = loadV4RequestValue();
    Reflect.deleteProperty(longerTrip, 'aloj_direccion');
    expect(tripRequestSchema.safeParse(longerTrip).success).toBe(false);
  });

  it('saves a day trip and reads it back the same', () => {
    const request = toTripRequest(tripRequestSchema.parse(loadDayTripRequestValue()));
    expect(request.accommodationAddress).toBeUndefined();
    const saved = serializeTripRequest(request);
    expect(saved).toMatchObject({ aloj_direccion: null });
    expect(toTripRequest(tripRequestSchema.parse(saved))).toEqual(request);
  });
});

describe('a plan for a day trip by plane', () => {
  it('goes from airport to airport with no issues', () => {
    const report = validateDayTrip();
    expect(listErrors(report.issues)).toEqual([]);
    const trip = requireTrip(report.trip);
    expect(trip.overview.accommodationAddress).toBeUndefined();
    // There is no accommodation to place, so nothing is approximate.
    expect(trip.notices.map((notice) => notice.message)).not.toContain(
      es.tripNotices.accommodationApproximate,
    );
  });

  it('shows no accommodation on the map nor in the summary', () => {
    const trip = requireTrip(validateDayTrip().trip);
    const markers = viewMapOf(trip).points.map((point) => point.marker);
    expect(markers.at(0)).toBe('airport');
    expect(markers.at(-1)).toBe('airport');
    expect(markers).not.toContain('accommodation');
    expect(buildSummaryView({ trip, tripId: 'lisboa', selections: {} }).accommodation).toBe(
      undefined,
    );
  });
});

describe('a plan for a day trip by car', () => {
  it('arrives at and leaves from the car park the AI chose', () => {
    const report = validateDayTrip({ travelMode: 'coche' });
    expect(listErrors(report.issues)).toEqual([]);
    const trip = requireTrip(report.trip);
    const points = viewMapOf(trip).points;
    expect([points.at(0), points.at(-1)]).toMatchObject([
      { marker: 'parking', title: 'Aparcamiento', placeQuery: '38.716677,-9.138248' },
      { marker: 'parking', title: 'Aparcamiento' },
    ]);
  });

  it('says the car park is approximate when the AI did not place it', () => {
    const trip = requireTrip(
      validateDayTrip({ travelMode: 'coche', hasParkingCoordinates: false }).trip,
    );
    const messages = trip.notices.map((notice) => notice.message);
    expect(messages).toContain(es.tripNotices.parkingApproximate);
    expect(messages).not.toContain(es.tripNotices.accommodationApproximate);
  });
});

describe('a plan for a day trip by car with a starting point', () => {
  const trip = requireTrip(
    validateDayTrip({ travelMode: 'coche', startingPoint: STARTING_POINT }).trip,
  );

  it('arrives at and leaves from that point', () => {
    const points = viewMapOf(trip).points;
    expect([points.at(0), points.at(-1)]).toMatchObject([
      { marker: 'parking', title: 'Punto de llegada', placeQuery: STARTING_POINT },
      { marker: 'parking', title: 'Punto de llegada' },
    ]);
  });

  it('shows it in the summary with directions to it', () => {
    const summary = buildSummaryView({ trip, tripId: 'lisboa', selections: {} });
    expect(summary.accommodation).toMatchObject({
      title: 'Punto de llegada',
      address: STARTING_POINT,
    });
  });

  it('says the starting point is approximate when the AI could not place it', () => {
    const approximate = requireTrip(
      validateDayTrip({
        travelMode: 'coche',
        startingPoint: STARTING_POINT,
        hasParkingCoordinates: false,
      }).trip,
    );
    expect(approximate.notices.map((notice) => notice.message)).toContain(
      es.tripNotices.startingPointApproximate,
    );
  });

  it('is ignored when the trip has an accommodation', () => {
    const request = loadV4RequestValue();
    request.punto_llegada = STARTING_POINT;
    const longerTrip = toTripRequest(tripRequestSchema.parse(request));
    expect(buildTripPrompt(longerTrip)).not.toContain('Punto de llegada');
  });
});

describe('the prompt for a day trip', () => {
  const flightPrompt = buildTripPrompt(
    toTripRequest(tripRequestSchema.parse(loadDayTripRequestValue())),
  );
  const carPrompt = buildTripPrompt(
    toTripRequest(tripRequestSchema.parse(loadDayTripRequestValue('coche'))),
  );

  it('is fixed by a snapshot, so any change to what the AI reads is reviewed', () => {
    expect(flightPrompt).toMatchSnapshot('by plane');
    expect(carPrompt).toMatchSnapshot('by car');
  });

  it('tells the AI there is no accommodation', () => {
    for (const prompt of [flightPrompt, carPrompt]) {
      expect(prompt).toContain('- Alojamiento: ninguno, es una excursión de un día');
      expect(prompt).toContain('no incluyas paradas de tipo "alojamiento"');
      expect(prompt).not.toContain('en la última de cada día, al alojamiento');
    }
  });

  it('asks for no accommodation coordinates by plane', () => {
    expect(flightPrompt).not.toContain('- aloj_lat');
    expect(flightPrompt).not.toContain('no se vuelve al alojamiento');
    expect(flightPrompt).toContain('entre el aeropuerto y la primera y la última parada');
  });

  it('tells the AI where the traveller arrives by car, when they said', () => {
    const prompt = buildTripPrompt(
      toTripRequest(tripRequestSchema.parse(loadDayTripRequestValue('coche', STARTING_POINT))),
    );
    expect(prompt).toMatchSnapshot('by car with a starting point');
    expect(prompt).toContain(`- Punto de llegada: ${STARTING_POINT}`);
    expect(prompt).toContain('desde el punto de llegada');
    expect(prompt).toContain('dónde aparcar cerca del punto de llegada');
    expect(prompt).toContain('coordenadas del punto de llegada');
    expect(prompt).not.toContain('elige un aparcamiento');
  });

  it('asks the AI where to park by car', () => {
    expect(carPrompt).toContain('- Llegada al destino: 2026-12-13 07:30');
    expect(carPrompt).toContain('- Salida de vuelta: 2026-12-13 21:45');
    expect(carPrompt).toContain('elige un aparcamiento cerca de la ruta');
    expect(carPrompt).toContain('coordenadas del aparcamiento elegido');
    expect(carPrompt).not.toContain('cerca del alojamiento');
  });
});
