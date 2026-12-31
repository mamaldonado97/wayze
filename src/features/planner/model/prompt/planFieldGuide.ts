// The prompt is the contract with the AI, not interface copy: it lives here in Spanish, next to
// the code that generates it, instead of in es.ts (ADR 0012).
import type { TravelMode, TripBase } from '../../../../domain/trip';
import {
  planDayRecord,
  planNoticeRecord,
  planPlaceRecord,
  planPracticalInfoRecord,
  planRestaurantRecord,
  planStopRecord,
  planTransportRecord,
  planTripRecord,
  transferModeEnum,
  type JsonFieldMap,
} from '../../../../schema';
import { es } from '../../../../shared/i18n';

/** A record of the plan as the prompt documents it. */
interface DocumentedRecord<Fields extends JsonFieldMap> {
  readonly record: {
    readonly fields: Fields;
    readonly fieldNames: readonly (keyof Fields & string)[];
  };
  /** What the field means for the AI, beyond its format. Keyed by field so a typo does not compile. */
  readonly hints: { readonly [FieldName in keyof Fields]?: string };
  /** Instead of the format's own description, when not every value applies to the trip. */
  readonly formats?: { readonly [FieldName in keyof Fields]?: string };
}

function documentRecord<Fields extends JsonFieldMap>(
  documented: DocumentedRecord<Fields>,
): DocumentedRecord<JsonFieldMap> {
  return documented as unknown as DocumentedRecord<JsonFieldMap>;
}

/** Short marks explained once by {@link PLAN_STRUCTURE_LEGEND}, instead of a note on every field. */
const PRESENCE_MARKS = {
  required: '',
  optional: ' [opcional]',
  unverifiable: ' [verificable]',
} as const;

export const PLAN_STRUCTURE_LEGEND =
  'Campos: sin marca, obligatorio; [opcional], omítelo si no aplica; [verificable], si no lo puedes contrastar escribe null (no lo inventes).';

function describeFields(
  documented: DocumentedRecord<JsonFieldMap>,
  indent: string,
  omittedFieldNames: readonly string[] = [],
): string[] {
  const fieldNames = documented.record.fieldNames.filter(
    (fieldName) => !omittedFieldNames.includes(fieldName),
  );
  return fieldNames.map((fieldName) => {
    const field = documented.record.fields[fieldName];
    const presence = field === undefined ? '' : PRESENCE_MARKS[field.presence];
    const hint = documented.hints[fieldName];
    const format = documented.formats?.[fieldName] ?? field?.format.expectedDescription ?? '';
    return `${indent}- ${fieldName}${presence}: ${format}${hint === undefined ? '' : ` — ${hint}`}`;
  });
}

/** What the prompt's structure depends on besides the plan's contracts. */
export interface PlanStructureOptions {
  readonly travelMode: TravelMode;
  /** On a day trip by car, `aloj_lat` and `aloj_lng` are the starting point's or the car park's. */
  readonly base: TripBase;
  /** The traveller picked the base's address from the suggestions: the AI need not place it. */
  readonly isBaseLocated: boolean;
}

const BASE_COORDINATES_HINT: Readonly<Record<TripBase, string>> = {
  accommodation:
    'coordenadas del alojamiento; si la dirección no basta para situarlo, omítelas (no las inventes)',
  startingPoint:
    'coordenadas del punto de llegada; si la dirección no basta para situarlo, omítelas (no las inventes)',
  parking: 'coordenadas del aparcamiento elegido',
  // Not asked: on a day trip by plane the fields are left out.
  none: '',
};

const documentTrip = (options: PlanStructureOptions) =>
  documentRecord({
    record: planTripRecord,
    hints: {
      pais: 'país del destino',
      tipo_cambio_eur:
        'cuántas unidades de moneda se dan hoy por 1 EUR (25 si 1 EUR son 25 CZK, no al revés); omítelo si moneda es EUR',
      idioma: 'idioma local',
      terreno:
        '"cuestas" si recorrer a pie el centro y los barrios del viaje supone cuestas fuertes o escaleras (Lisboa, Oporto); si no, "llano"',
      aloj_lat: BASE_COORDINATES_HINT[options.base],
      llegada_terminal:
        'la terminal habitual para ese vuelo; si no se puede deducir, omítela y añade un aviso',
      llegada_lat: 'coordenadas del aeropuerto de llegada',
      salida_terminal: 'terminal de salida, con el mismo criterio',
      salida_lat: 'coordenadas del aeropuerto de salida',
    },
  });

/** What only matters when flying: by car there is no airport to research. */
const AIRPORT_FIELD_NAMES: readonly (keyof typeof planTripRecord.fields)[] = [
  'llegada_terminal',
  'llegada_lat',
  'llegada_lng',
  'salida_terminal',
  'salida_lat',
  'salida_lng',
];

const ACCOMMODATION_FIELD_NAMES: readonly (keyof typeof planTripRecord.fields)[] = [
  'aloj_lat',
  'aloj_lng',
];

/** By car there is no airport; on a day trip by plane, no accommodation nor car park either. */
/**
 * By car there is no airport; the base needs no coordinates when the form
 * already has them, or when there is no base (a day trip by plane).
 */
function listOmittedTripFieldNames(options: PlanStructureOptions): readonly string[] {
  const isBaseKnown = options.isBaseLocated || options.base === 'none';
  return [
    ...(options.travelMode === 'car' ? AIRPORT_FIELD_NAMES : []),
    ...(isBaseKnown ? ACCOMMODATION_FIELD_NAMES : []),
  ];
}

const DAY = documentRecord({
  record: planDayRecord,
  hints: {
    fecha: 'una entrada por cada fecha del viaje, también las de solo llegada o salida',
    festivo: 'festivo local o nacional',
    eventos: 'eventos de ese día con su horario',
  },
});

const ARRIVAL_TIME_SOURCE: Readonly<Record<TravelMode, string>> = {
  flight: 'la hora del vuelo',
  car: 'la hora de llegada',
};

const LAST_TRANSFER_HINT = {
  accommodation:
    'cómo se va a la SIGUIENTE parada; en la última de cada día, al alojamiento; en la última del viaje, "ninguno"',
  dayTrip: 'cómo se va a la SIGUIENTE parada; en la última del viaje, "ninguno"',
} as const;

/** The travellers' car is only a choice for those who come in it. */
const TRANSFER_MODES: Readonly<Record<TravelMode, string>> = {
  flight: es.formats.oneOf(
    transferModeEnum.csvValues.filter((mode) => mode !== transferModeEnum.format.serialize('car')),
  ),
  car: es.formats.oneOf(transferModeEnum.csvValues),
};

const TRANSFER_HINTS: Readonly<
  Record<TravelMode, { readonly minutes: string; readonly cost: string; readonly detail: string }>
> = {
  flight: {
    minutes: 'minutos totales del traslado, con esperas, transbordos y tramos a pie',
    cost: 'coste por persona: el billete más barato válido; en taxi/VTC, el total entre los viajeros; a pie, 0',
    detail: 'líneas, paradas o indicaciones',
  },
  car: {
    minutes:
      'minutos totales del traslado, con esperas, transbordos y tramos a pie; en coche, con el tráfico de esa hora, 5-10 min para aparcar y el paseo desde el aparcamiento',
    cost: 'coste por persona: el billete más barato válido; en taxi/VTC, el total entre los viajeros; en coche, el combustible aproximado, los peajes y el aparcamiento entre los viajeros; a pie, 0',
    detail: 'líneas, paradas o indicaciones; en coche, la carretera y dónde aparcar',
  },
};

const documentStop = ({ travelMode, base }: PlanStructureOptions) =>
  documentRecord({
    record: planStopRecord,
    formats: { traslado_modo: TRANSFER_MODES[travelMode] },
    hints: {
      ref_id: 'el id del lugar o restaurante; en las comidas, la opción principal',
      hora_inicio: `en la primera parada de cada día, en cada desayuno, comida y cena (a la hora local habitual; si la parada anterior se alarga, la app la retrasa) y cuando la hora importa (apertura, evento, atardecer, reserva). En las demás omítela: la app encadena cada parada tras la anterior y su traslado, y espera a que abra si llega antes. En la llegada tampoco la escribas: toma ${ARRIVAL_TIME_SOURCE[travelMode]}`,
      duracion_min: 'según la sección DURACIONES',
      opciones_ids: 'en las comidas, las 3 opciones (incluida la principal)',
      plan_b_ref_id: 'lugar cubierto alternativo si llueve; omítelo si la parada ya es cubierta',
      traslado_modo:
        base === 'accommodation' ? LAST_TRANSFER_HINT.accommodation : LAST_TRANSFER_HINT.dayTrip,
      traslado_min: TRANSFER_HINTS[travelMode].minutes,
      traslado_coste_pp: TRANSFER_HINTS[travelMode].cost,
      traslado_detalle: TRANSFER_HINTS[travelMode].detail,
    },
  });

// Without them the app looks the address up, so a gap is better than an invented position.
const COORDINATES_HINT =
  'null solo si no encuentras su ficha; entonces escribe la dirección completa (calle, número y ciudad), con la que la app lo situará';

const PLACE = documentRecord({
  record: planPlaceRecord,
  hints: {
    descripcion: '1-2 frases sobre qué es y qué ver',
    lat: COORDINATES_HINT,
    horario_dias_viaje:
      'el horario de CADA fecha del viaje de lo que se visita: si es un mercadillo, una plaza o una fachada, su propio horario ("24h" si siempre se puede ver), no el del interior; null en una fecha si no se conoce',
    cierre_temporal: 'obras o cierres parciales que afecten a las fechas',
    precio_adulto: '0 si es gratis; si las fuentes discrepan, el más alto y un aviso',
    franja_reserva_min:
      'si la entrada se reserva por franjas horarias, los minutos entre una y otra (15, 30, 60…), sobre todo si recomiendas reservarla; omítelo si no hay franjas',
    recomendacion: 'pagar, exterior o gratis, según el criterio de entradas',
    motivo_recomendacion: 'una frase que lo justifique',
    duracion_min: 'duración recomendada de la visita',
    imprescindible:
      'true en los 2-4 lugares del viaje que el viajero no debería perderse según sus intereses; si el día se retrasa, la app nunca propondrá saltarlos. Omítelo en los demás',
    fuente: 'la fuente más fiable consultada',
  },
});

const RESTAURANT = documentRecord({
  record: planRestaurantRecord,
  hints: {
    lat: COORDINATES_HINT,
    precio_pp_min:
      'principal y bebida por persona; sin un precio exacto, estímalo con la carta o las reseñas y ponlo en campos_sin_verificar: solo null si no hay ninguna pista',
    horario_dias_viaje:
      'el horario de cocina de CADA fecha del viaje; null en una fecha si no se conoce',
  },
});

const TRANSPORT = documentRecord({
  record: planTransportRecord,
  hints: {
    nombre:
      'solo en una tarjeta o pase: su nombre exacto, tal como hay que pedirlo, con la modalidad',
    donde_conseguirlo:
      'solo en una tarjeta o pase: dónde se compra o recoge, empezando por lo primero que encuentra el viajero al llegar (máquinas, taquillas, quioscos, app)',
    descripcion: 'en el pase turístico, el cálculo: "Pase 48 h: X €; entradas + transporte: Y €"',
    recomendado: 'si conviene usarlo en este viaje',
  },
});

const PRACTICAL_INFO = documentRecord({ record: planPracticalInfoRecord, hints: {} });

const NOTICE = documentRecord({
  record: planNoticeRecord,
  hints: { ref_id: 'a qué se refiere, si es a algo con id' },
});

/** The structure of the answer, field by field, generated from the v4 contracts. */
export function describePlanStructure(options: PlanStructureOptions): string {
  return [
    PLAN_STRUCTURE_LEGEND,
    'viaje: un objeto con',
    ...describeFields(documentTrip(options), '  ', listOmittedTripFieldNames(options)),
    'lugares: una lista; ids L01, L02… sin huecos; cada lugar con',
    ...describeFields(PLACE, '  '),
    'restaurantes: una lista; ids R01, R02… sin huecos; cada uno con',
    ...describeFields(RESTAURANT, '  '),
    'dias: una lista, en orden de fecha; cada día con',
    ...describeFields(DAY, '  '),
    '  - paradas: lista en orden cronológico; cada parada con',
    ...describeFields(documentStop(options), '    '),
    'transporte: una lista; ids T01, T02… sin huecos; cada opción con',
    ...describeFields(TRANSPORT, '  '),
    'info_practica: una lista; cada dato con',
    ...describeFields(PRACTICAL_INFO, '  '),
    'avisos: una lista de 10 como máximo, por importancia; cada aviso con',
    ...describeFields(NOTICE, '  '),
  ].join('\n');
}
