import type { ValidationIssueCode } from '../../src/features/import';
import type { JsonObject } from './v4Fixture';

/** What a v4 fixture validates: the pasted text, or the plan (and guide) already parsed. */
export type V4FixtureInput =
  | { readonly text: string }
  | { readonly plan: unknown; readonly guide?: unknown };

/**
 * One invalid answer per issue code, each derived
 * from the valid Lisbon plan (and guide) by a single change. Typed as a record
 * over every code, so a new code cannot be added without its fixture.
 */
export interface InvalidV4Fixture {
  readonly description: string;
  readonly build: (valid: { plan: JsonObject; guide: JsonObject[] }) => V4FixtureInput;
  readonly expectedPath?: readonly (string | number)[];
  readonly expectedLineNumber?: number;
  /** Warnings that the change inevitably brings along with the issue under test. */
  readonly accompanyingWarnings?: readonly ValidationIssueCode[];
}

type Path = readonly (string | number)[];

/** Sets the value at `path` in a fixture copy (an `undefined` value removes the key). */
function setAt(root: JsonObject, path: Path, value: unknown): JsonObject {
  const parentPath = path.slice(0, -1);
  const key = path.at(-1);
  let parent: unknown = root;
  for (const segment of parentPath) {
    parent = (parent as Record<string | number, unknown>)[segment];
  }
  if (value === undefined) {
    Reflect.deleteProperty(parent as object, key ?? '');
  } else {
    (parent as Record<string | number, unknown>)[key ?? ''] = value;
  }
  return root;
}

function changePlan(path: Path, value: unknown): InvalidV4Fixture['build'] {
  return ({ plan }) => ({ plan: setAt(plan, path, value) });
}

// Positions in the valid plan, by what they are.
const SATURDAY = 1;
const SUNDAY = 2;
const SATURDAY_BREAKFAST: Path = ['dias', SATURDAY, 'paradas', 0];
const SENHORA_DO_MONTE_STOP: Path = ['dias', SATURDAY, 'paradas', 1];
const GRACA_STOP: Path = ['dias', SATURDAY, 'paradas', 2];
const JERONIMOS_STOP: Path = ['dias', SUNDAY, 'paradas', 3];
const DEPARTURE_STOP: Path = ['dias', SUNDAY, 'paradas', 8];
const FIRST_PLACE: Path = ['lugares', 0];
const JERONIMOS_PLACE: Path = ['lugares', 10];
const RAIN_PLAN_PLACE: Path = ['lugares', 14];
const LAST_TRANSPORT_INDEX = 4;

function everyTripDate(hours: string): Record<string, string> {
  return { '2026-12-11': hours, '2026-12-12': hours, '2026-12-13': hours };
}

export const INVALID_V4_FIXTURES: Record<ValidationIssueCode, InvalidV4Fixture> = {
  MISSING_SECTION: {
    description: 'the plan has no days',
    build: changePlan(['dias'], undefined),
    expectedPath: ['dias'],
  },
  UNSUPPORTED_SCHEMA_VERSION: {
    description: 'the answer is marked with another format',
    build: changePlan(['formato'], 'wayze-plan-v3'),
    expectedPath: ['formato'],
  },
  JSON_NOT_FOUND: {
    description: 'the AI answered with text only',
    build: () => ({ text: 'Lo siento, no puedo ayudarte con eso.' }),
  },
  JSON_SYNTAX_ERROR: {
    description: 'a comma is missing between two keys',
    build: ({ plan }) => ({
      text: JSON.stringify(plan, null, 2).replace('"wayze-plan-v4",', '"wayze-plan-v4"'),
    }),
    expectedLineNumber: 3,
  },

  JSON_TRUNCATED: {
    description: 'the answer stops halfway',
    build: ({ plan }) => {
      const text = JSON.stringify(plan, null, 2);
      return { text: ['```json', text.slice(0, text.length / 2)].join('\n') };
    },
  },

  REQUIRED_FIELD_EMPTY: {
    description: 'a place without a name',
    build: changePlan([...FIRST_PLACE, 'nombre'], ''),
    expectedPath: [...FIRST_PLACE, 'nombre'],
  },
  PLACEHOLDER_VALUE: {
    description: 'an address written as N/A',
    build: changePlan([...FIRST_PLACE, 'direccion'], 'N/A'),
    expectedPath: [...FIRST_PLACE, 'direccion'],
  },
  ENUM_VALUE_NOT_ALLOWED: {
    description: 'a category that does not exist',
    build: changePlan([...FIRST_PLACE, 'categoria'], 'atracción'),
    expectedPath: [...FIRST_PLACE, 'categoria'],
  },
  INVALID_DATE: {
    description: 'an impossible date',
    build: changePlan(['dias', 0, 'fecha'], '2026-12-32'),
    expectedPath: ['dias', 0, 'fecha'],
  },
  INVALID_TIME: {
    description: 'a start at 25:00',
    build: changePlan([...SATURDAY_BREAKFAST, 'hora_inicio'], '25:00'),
    expectedPath: [...SATURDAY_BREAKFAST, 'hora_inicio'],
  },
  INVALID_NUMBER: {
    description: 'a duration with its unit',
    build: changePlan([...SATURDAY_BREAKFAST, 'duracion_min'], '30 min'),
    expectedPath: [...SATURDAY_BREAKFAST, 'duracion_min'],
  },
  INVALID_COORDINATE: {
    description: 'a latitude beyond the pole',
    build: changePlan([...FIRST_PLACE, 'lat'], 123.456789),
    expectedPath: [...FIRST_PLACE, 'lat'],
  },
  INVALID_BOOLEAN: {
    description: 'a yes-or-no field answered with maybe',
    build: changePlan([...FIRST_PLACE, 'cubierto'], 'quizá'),
    expectedPath: [...FIRST_PLACE, 'cubierto'],
  },
  INVALID_OPENING_HOURS: {
    description: 'opening hours in words',
    build: changePlan([...FIRST_PLACE, 'horario_dias_viaje'], { '2026-12-11': 'mañanas' }),
    expectedPath: [...FIRST_PLACE, 'horario_dias_viaje'],
  },
  INVALID_ID_FORMAT: {
    description: 'a place id with one digit',
    build: changePlan([...FIRST_PLACE, 'id'], 'L1'),
    expectedPath: [...FIRST_PLACE, 'id'],
  },
  INVALID_URL: {
    description: 'a source without https://',
    build: changePlan([...FIRST_PLACE, 'fuente'], 'www.example.com'),
    expectedPath: [...FIRST_PLACE, 'fuente'],
  },
  INVALID_PHONE: {
    description: 'a phone without the country code',
    build: changePlan(['restaurantes', 0, 'telefono'], '213 456 789'),
    expectedPath: ['restaurantes', 0, 'telefono'],
  },
  INVALID_TIME_ZONE: {
    description: 'a time zone written as an offset',
    build: changePlan(['viaje', 'zona_horaria'], 'GMT+1'),
    expectedPath: ['viaje', 'zona_horaria'],
  },
  INVALID_CURRENCY: {
    description: 'a currency in words',
    build: changePlan(['viaje', 'moneda'], 'euros'),
    expectedPath: ['viaje', 'moneda'],
  },
  UNKNOWN_UNVERIFIED_COLUMN: {
    description: 'an unverified field that does not exist',
    build: changePlan([...FIRST_PLACE, 'campos_sin_verificar'], ['horario']),
    expectedPath: [...FIRST_PLACE, 'campos_sin_verificar'],
    accompanyingWarnings: ['UNVERIFIED_FIELDS_PRESENT'],
  },
  JSON_TYPE_MISMATCH: {
    description: 'the places as an object instead of a list',
    build: changePlan(['lugares'], { L01: 'Miradouro da Senhora do Monte' }),
    expectedPath: ['lugares'],
  },
  DAY_START_TIME_MISSING: {
    description: 'the first stop of Saturday without a time',
    build: changePlan([...SATURDAY_BREAKFAST, 'hora_inicio'], null),
    expectedPath: [...SATURDAY_BREAKFAST, 'hora_inicio'],
  },
  COORDINATE_PRECISION_LOW: {
    description: 'a latitude with two decimals',
    build: changePlan([...FIRST_PLACE, 'lat'], 38.72),
    expectedPath: [...FIRST_PLACE, 'lat'],
  },
  UNVERIFIED_FIELDS_PRESENT: {
    description: 'a price left unverified',
    build: ({ plan }) => {
      setAt(plan, [...FIRST_PLACE, 'precio_adulto'], null);
      return { plan: setAt(plan, [...FIRST_PLACE, 'campos_sin_verificar'], ['precio_adulto']) };
    },
    expectedPath: [...FIRST_PLACE, 'campos_sin_verificar'],
  },

  DUPLICATE_ID: {
    description: 'the last transport option is repeated',
    build: ({ plan }) => {
      const transport = plan.transporte as unknown[];
      transport.push(structuredClone(transport[LAST_TRANSPORT_INDEX]));
      return { plan };
    },
    expectedPath: ['transporte', LAST_TRANSPORT_INDEX + 1, 'id'],
  },
  ID_SEQUENCE_GAP: {
    description: 'transport ids skip T05',
    build: changePlan(['transporte', LAST_TRANSPORT_INDEX, 'id'], 'T06'),
    expectedPath: ['transporte', 'id'],
  },
  REFERENCE_NOT_FOUND: {
    description: 'a notice about a place that does not exist',
    build: changePlan(['avisos', 0, 'ref_id'], 'L21'),
    expectedPath: ['avisos', 0, 'ref_id'],
  },
  REFERENCE_TYPE_MISMATCH: {
    description: 'an activity pointing at a restaurant',
    build: changePlan([...SENHORA_DO_MONTE_STOP, 'ref_id'], 'R01'),
    expectedPath: [...SENHORA_DO_MONTE_STOP, 'ref_id'],
  },
  PLAN_B_NOT_COVERED: {
    description: 'a plan B that is outdoors',
    build: changePlan([...SENHORA_DO_MONTE_STOP, 'plan_b_ref_id'], 'L02'),
    expectedPath: [...SENHORA_DO_MONTE_STOP, 'plan_b_ref_id'],
  },

  EMPTY_ITINERARY: {
    description: 'the AI planned no visit at all',
    build: ({ plan }) => {
      for (const day of plan.dias as JsonObject[]) {
        Reflect.deleteProperty(day, 'paradas');
      }
      return { plan };
    },
  },
  DAYS_TABLE_DATES_MISMATCH: {
    description: 'a day after the trip',
    build: ({ plan }) => {
      (plan.dias as unknown[]).push({ fecha: '2026-12-14', festivo: false, paradas: [] });
      return { plan };
    },
    expectedPath: ['dias', 3, 'fecha'],
  },
  TIME_CHAINING_VIOLATION: {
    description: 'a stop fixed well before the previous one plus its walk',
    build: changePlan([...GRACA_STOP, 'hora_inicio'], '09:50'),
    expectedPath: [...GRACA_STOP, 'hora_inicio'],
  },
  IMPOSSIBLE_TRANSFER: {
    description: 'the breakfast place located in Porto',
    build: ({ plan }) => {
      setAt(plan, ['restaurantes', 0, 'lat'], 41.149612);
      return { plan: setAt(plan, ['restaurantes', 0, 'lng'], -8.610123) };
    },
    expectedPath: [...SATURDAY_BREAKFAST, 'traslado_min'],
  },
  OPENING_HOURS_DATES_MISMATCH: {
    description: 'opening hours missing the last trip date',
    build: changePlan([...RAIN_PLAN_PLACE, 'horario_dias_viaje'], {
      '2026-12-11': '10:00-18:00',
      '2026-12-12': '10:00-18:00',
    }),
    expectedPath: [...RAIN_PLAN_PLACE, 'horario_dias_viaje'],
  },
  CLOSED_ON_DATE: {
    description: 'the monastery closed on the day of the visit',
    build: changePlan([...JERONIMOS_PLACE, 'horario_dias_viaje'], {
      '2026-12-11': '09:30-17:30',
      '2026-12-12': '09:30-17:30',
      '2026-12-13': 'cerrado',
    }),
    expectedPath: [...JERONIMOS_STOP, 'ref_id'],
  },
  OUTSIDE_OPENING_HOURS: {
    description: 'the monastery closes before the visit ends',
    build: changePlan([...JERONIMOS_PLACE, 'horario_dias_viaje'], everyTripDate('09:30-15:00')),
    expectedPath: [...JERONIMOS_STOP, 'ref_id'],
  },
  DAY_WITHOUT_MEALS: {
    description: 'a day of visits without a single meal',
    build: ({ plan }) => {
      const day = (plan.dias as JsonObject[])[SATURDAY] ?? {};
      const visits = (day.paradas as JsonObject[]).filter((stop) => stop.tipo !== 'comida');
      day.paradas = visits.map((stop, index) =>
        index === 0 ? { ...stop, hora_inicio: '08:30' } : stop,
      );
      // As pasted: a saved trip is never checked for it.
      return { text: JSON.stringify(plan) };
    },
    expectedPath: ['dias', SATURDAY, 'paradas'],
  },
  MEAL_OPTION_CLOSED: {
    description: 'an alternative breakfast place closed that day',
    build: changePlan(['restaurantes', 1, 'horario_dias_viaje'], everyTripDate('cerrado')),
    expectedPath: [...SATURDAY_BREAKFAST, 'opciones_ids'],
  },
  DEPARTURE_STOP_MISSING: {
    description: 'the last stop is the accommodation instead of the airport',
    build: ({ plan }) => {
      setAt(plan, [...DEPARTURE_STOP, 'tipo'], 'alojamiento');
      return { plan: setAt(plan, [...DEPARTURE_STOP, 'ref_id'], 'ALOJAMIENTO') };
    },
    expectedPath: ['dias'],
  },
  DEPARTURE_TOO_LATE: {
    description: 'reaching the airport 75 minutes before the flight',
    build: changePlan([...DEPARTURE_STOP, 'hora_inicio'], '20:30'),
    expectedPath: [...DEPARTURE_STOP, 'hora_inicio'],
  },
  MEAL_OPTIONS_COUNT_INVALID: {
    description: 'a breakfast with two options',
    build: changePlan([...SATURDAY_BREAKFAST, 'opciones_ids'], ['R01', 'R02']),
    expectedPath: [...SATURDAY_BREAKFAST, 'opciones_ids'],
  },
  GUIDE_SECTIONS_INCOMPLETE: {
    description: 'a visited place with four guide sections',
    build: ({ plan, guide }) => {
      (guide[0]?.apartados as unknown[]).pop();
      return { plan, guide };
    },
    expectedPath: ['guia', 'lugar_id'],
  },
  MEAL_PRICE_RANGE_MIX: {
    description: 'two upscale breakfast options',
    build: ({ plan }) => {
      setAt(plan, ['restaurantes', 0, 'gama'], 'alta');
      return { plan: setAt(plan, ['restaurantes', 1, 'gama'], 'alta') };
    },
    expectedPath: [...SATURDAY_BREAKFAST, 'opciones_ids'],
  },
  GUIDE_TEXT_LENGTH_OUT_OF_RANGE: {
    description: 'a guide text far too short',
    build: ({ plan, guide }) => {
      (guide[0]?.apartados as unknown[])[0] = 'Un mirador muy alto.';
      return { plan, guide };
    },
    expectedPath: ['guia', 0, 'apartados', 0],
  },
  PLAN_B_MISSING: {
    description: 'an outdoor stop without plan B',
    build: changePlan([...SENHORA_DO_MONTE_STOP, 'plan_b_ref_id'], null),
    expectedPath: [...SENHORA_DO_MONTE_STOP, 'plan_b_ref_id'],
  },
};
