import { describe, expect, it } from 'vitest';
import { validatePlanText, validatePlanValue } from '../src/features/import';
import { removeTrailingCommas } from '../src/features/import/model/v4/extractJsonValue';
import { loadV4Plan, loadV4Request, type JsonObject } from './fixtures/v4Fixture';

function getFirstPlace(plan: JsonObject): JsonObject {
  return (plan.lugares as JsonObject[])[0] ?? {};
}

function getSaturdayBreakfast(plan: JsonObject): JsonObject {
  const saturday = (plan.dias as JsonObject[])[1] ?? {};
  return (saturday.paradas as JsonObject[])[0] ?? {};
}

function validate(plan: JsonObject) {
  return validatePlanValue({ request: loadV4Request(), plan });
}

describe('v4 forgives what can be fixed without asking the AI', () => {
  it('accepts empty optional fields left out instead of null', () => {
    const plan = loadV4Plan();
    const stripNulls = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return value.map(stripNulls);
      }
      if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
          Object.entries(value)
            .filter(([, fieldValue]) => fieldValue !== null)
            .map(([key, fieldValue]) => [key, stripNulls(fieldValue)]),
        );
      }
      return value;
    };
    expect(validate(stripNulls(plan) as JsonObject).issues).toEqual([]);
  });

  it('ignores case and accents in enum values', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).categoria = 'Mirador';
    getSaturdayBreakfast(plan).traslado_modo = 'A PIE';
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    expect(report.trip?.places[0]?.category).toBe('viewpoint');
  });

  it('reads yes-or-no, numbers, times and ids written loosely', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).cubierto = 'no';
    getFirstPlace(plan).precio_adulto = '0,0';
    getSaturdayBreakfast(plan).hora_inicio = '9:00';
    getSaturdayBreakfast(plan).opciones_ids = 'r01;R02; R03';
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    expect(report.trip?.itinerary[2]?.startTime).toBe(9 * 60);
    expect(report.trip?.itinerary[2]?.mealOptionIds).toEqual(['R01', 'R02', 'R03']);
  });

  it('accepts opening hours as v3 text too', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).horario_dias_viaje = '2026-12-11 24h; 2026-12-12 24h; 2026-12-13 24h';
    expect(validate(plan).issues).toEqual([]);
  });

  it('reads 24:00 as closing at midnight, as places write it', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).horario_dias_viaje = {
      '2026-12-11': '08:00-24:00',
      '2026-12-12': '08:00-24:00',
      '2026-12-13': '08:00-24:00',
    };
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    expect(report.trip?.places[0]?.openingHours?.[0]?.hours).toEqual({
      kind: 'intervals',
      intervals: [{ startMinutes: 480, endMinutes: 1440 }],
    });
  });

  it('accepts a meal with a single restaurant, offering it as its only option', () => {
    const plan = loadV4Plan();
    // A snack in a real answer: one place, no alternatives.
    Reflect.deleteProperty(getSaturdayBreakfast(plan), 'opciones_ids');
    const report = validate(plan);
    expect(report.canCreateSheet).toBe(true);
    expect(report.issues.map((issue) => issue.severity)).toEqual(['warning']);
    expect(report.trip?.itinerary[2]?.mealOptionIds).toEqual(['R01']);
  });

  it('reads opening hours left null on some dates as unknown on those dates', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).horario_dias_viaje = {
      '2026-12-11': null,
      '2026-12-12': '24h',
      '2026-12-13': null,
    };
    const rainPlan = (plan.lugares as JsonObject[])[14] ?? {};
    rainPlan.horario_dias_viaje = { '2026-12-11': null, '2026-12-12': null, '2026-12-13': null };
    const report = validate(plan);
    expect(report.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(report.trip?.places[0]?.openingHours).toHaveLength(1);
    expect(report.trip?.places[14]?.openingHours).toEqual([]);
  });

  it('places an accommodation the AI could not locate in the middle of the trip, and says so', () => {
    const plan = loadV4Plan();
    const trip = plan.viaje as JsonObject;
    trip.aloj_lat = null;
    trip.aloj_lng = null;
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    const coordinates = report.trip?.overview.accommodationCoordinates;
    expect(coordinates?.latitude).toBeCloseTo(38.71, 1);
    expect(coordinates?.longitude).toBeCloseTo(-9.16, 1);
    expect(report.trip?.notices.at(-1)).toMatchObject({ kind: 'unverified', refId: 'ALOJAMIENTO' });
  });

  it('moves a meal back when the previous stop runs later than its time', () => {
    const plan = loadV4Plan();
    // Saturday's lunch comes after the Praça do Comércio stop, which ends at 12:50, and a 10 min
    // walk: the AI's 5 min are short for the distance.
    const saturday = (plan.dias as JsonObject[])[1] ?? {};
    const lunch = (saturday.paradas as JsonObject[])[7] ?? {};
    lunch.hora_inicio = '12:30';
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    const lunchStop = report.trip?.itinerary.find((stop) => stop.refId === 'R04');
    expect(lunchStop?.startTime).toBe(13 * 60);
  });

  it('starts a visit nobody has booked a few minutes late, but never a booked one', () => {
    const plan = loadV4Plan();
    const saturday = (plan.dias as JsonObject[])[1] ?? {};
    const stop = (saturday.paradas as JsonObject[])[2] ?? {};
    stop.hora_inicio = '10:10';
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    const [late] =
      report.trip?.itinerary.filter((candidate) => candidate.refId === stop.ref_id) ?? [];
    expect(late?.startTime).toBeGreaterThan(10 * 60 + 10);
    expect(late?.startTime).toBeLessThanOrEqual(10 * 60 + 20);

    const place = (plan.lugares as JsonObject[]).find((item) => item.id === stop.ref_id);
    Object.assign(place ?? {}, { requiere_reserva: true });
    expect(validate(plan).issues.map((issue) => issue.code)).toEqual(['TIME_CHAINING_VIOLATION']);
  });

  it('takes a visit to the accommodation as being at the accommodation', () => {
    const plan = loadV4Plan();
    const friday = (plan.dias as JsonObject[])[0] ?? {};
    const arrival = (friday.paradas as JsonObject[])[0] ?? {};
    friday.paradas = [
      arrival,
      {
        ...arrival,
        tipo: 'actividad',
        ref_id: 'ALOJAMIENTO',
        titulo: 'Alojamiento',
        duracion_min: 0,
        traslado_modo: 'ninguno',
        traslado_min: 0,
      },
    ];
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    expect(report.trip?.itinerary[1]?.kind).toBe('accommodation');
  });

  it('leaves out invented names from the unverified fields', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).campos_sin_verificar = ['Descripción', 'horario_cocina_2027', null, {}];
    const report = validate(plan);
    expect(report.canCreateSheet).toBe(true);
    expect(report.trip?.places[0]?.unverifiedFields).toEqual(['descripcion']);
  });

  it('keeps opening a saved trip with a day without meals', () => {
    const plan = loadV4Plan();
    for (const day of plan.dias as JsonObject[]) {
      const [first, ...others] = day.paradas as JsonObject[];
      const visits = others.filter((stop) => stop.tipo !== 'comida');
      day.paradas =
        first === undefined ? [] : first.tipo === 'comida' ? visits : [first, ...visits];
      Object.assign((day.paradas as JsonObject[])[0] ?? {}, { hora_inicio: '10:00' });
    }
    expect(validate(plan).issues.map((issue) => issue.code)).not.toContain('DAY_WITHOUT_MEALS');
  });

  it('accepts airports without coordinates', () => {
    const plan = loadV4Plan();
    const trip = plan.viaje as JsonObject;
    for (const field of ['llegada_lat', 'llegada_lng', 'salida_lat', 'salida_lng']) {
      Reflect.deleteProperty(trip, field);
    }
    const report = validate(plan);
    expect(report.issues).toEqual([]);
    expect(report.trip?.itinerary[0]?.transferToNext.distanceMeters).toBe(0);
  });

  it('joins an answer cut and resumed in a second code block', () => {
    const text = JSON.stringify(loadV4Plan(), null, 2);
    const cutAt = text.indexOf('"lugares"');
    const resumed = [
      '```json',
      text.slice(0, cutAt),
      '```',
      'continúa',
      '```json',
      text.slice(cutAt),
      '```',
    ].join('\n');
    expect(validatePlanText({ request: loadV4Request(), text: resumed }).issues).toEqual([]);
  });

  it('drops trailing commas, but only outside strings', () => {
    expect(removeTrailingCommas('{"a": [1, 2,], "b": "x,}",\n}')).toBe(
      '{"a": [1, 2], "b": "x,}"\n}',
    );
    expect(removeTrailingCommas('{"a": "comillas \\" ,]"}')).toBe('{"a": "comillas \\" ,]"}');
    const text = JSON.stringify(loadV4Plan(), null, 2).replace(/\n(\s*)\]/u, ',\n$1]');
    expect(validatePlanText({ request: loadV4Request(), text }).issues).toEqual([]);
  });
});

describe('v4 corrections', () => {
  it('checks only the keys a correction brings and never yields a trip', () => {
    const plan = loadV4Plan();
    const report = validate({ formato: 'wayze-correccion-v4', avisos: plan.avisos });
    expect(report.kind).toBe('correction');
    expect(report.issues).toEqual([]);
    expect(report.trip).toBeUndefined();
  });

  it('reports errors inside a correction with their path', () => {
    const report = validate({
      formato: 'wayze-correccion-v4',
      avisos: [{ tipo: 'aviso', mensaje: 'Reserva' }],
    });
    expect(report.issues.map((issue) => [issue.code, issue.path])).toEqual([
      ['ENUM_VALUE_NOT_ALLOWED', ['avisos', 0, 'tipo']],
    ]);
  });

  it('treats an answer with only some keys and no format as a correction', () => {
    expect(validate({ transporte: loadV4Plan().transporte }).kind).toBe('correction');
  });

  it('rejects an answer that is not an object', () => {
    const report = validatePlanValue({ request: loadV4Request(), plan: [1, 2] });
    expect(report.issues.map((issue) => issue.code)).toEqual(['JSON_TYPE_MISMATCH']);
  });
});
