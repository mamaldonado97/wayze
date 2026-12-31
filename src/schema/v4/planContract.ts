import { z } from 'zod';
import {
  bestTimeOfDayEnum,
  mealMomentEnum,
  noticeKindEnum,
  placeCategoryEnum,
  practicalInfoCategoryEnum,
  priceRangeEnum,
  reservationPolicyEnum,
  stopKindEnum,
  terrainEnum,
  ticketRecommendationEnum,
  transferModeEnum,
  transportKindEnum,
} from '../enums';
import { es } from '../../shared/i18n';
import {
  noticeReferenceIdFormat,
  placeIdFormat,
  restaurantIdFormat,
  restaurantIdListFormat,
  stopReferenceIdFormat,
  transportIdFormat,
} from '../ids';
import {
  createJsonEnumFormat,
  createJsonIdFormat,
  createJsonListFormat,
  jsonBooleanFormat,
  jsonColumnNameListFormat,
  jsonCurrencyFormat,
  jsonDecimalFormat,
  jsonExchangeRateFormat,
  jsonIsoDateFormat,
  jsonLatitudeFormat,
  jsonLongitudeFormat,
  jsonNonNegativeIntegerFormat,
  jsonOpeningHoursFormat,
  jsonPhoneFormat,
  jsonTextFormat,
  jsonTimeOfDayFormat,
  jsonTimeZoneFormat,
  jsonUrlFormat,
} from './jsonFormats';
import {
  defineJsonRecord,
  optionalField,
  requiredField,
  unverifiableField,
  type ParsedJsonRecord,
} from './jsonRecord';

/** Value of `formato` in the AI's answer to the trip prompt. */
export const PLAN_FORMAT = 'wayze-plan-v4';

/** Value of `formato` in a correction: only the keys that changed, each one complete. */
export const PLAN_CORRECTION_FORMAT = 'wayze-correccion-v4';

const placeId = createJsonIdFormat(placeIdFormat);
const restaurantId = createJsonIdFormat(restaurantIdFormat);

/** What only the AI knows about the trip; the rest of `viaje` comes from the form. */
export const planTripRecord = defineJsonRecord({
  pais: requiredField(jsonTextFormat),
  moneda: requiredField(jsonCurrencyFormat),
  // Optional: it can be added or corrected in the summary.
  tipo_cambio_eur: optionalField(jsonExchangeRateFormat),
  zona_horaria: requiredField(jsonTimeZoneFormat),
  idioma: requiredField(jsonTextFormat),
  // Optional: plans from before it read as flat, and a missing one is no reason to ask the AI again.
  terreno: optionalField(createJsonEnumFormat(terrainEnum)),
  // Optional: with a vague address the AI cannot place it, and it should not guess.
  aloj_lat: optionalField(jsonLatitudeFormat),
  aloj_lng: optionalField(jsonLongitudeFormat),
  llegada_terminal: optionalField(jsonTextFormat),
  // Airport coordinates only serve the distance of the airport transfers: optional.
  llegada_lat: optionalField(jsonLatitudeFormat),
  llegada_lng: optionalField(jsonLongitudeFormat),
  salida_terminal: optionalField(jsonTextFormat),
  salida_lat: optionalField(jsonLatitudeFormat),
  salida_lng: optionalField(jsonLongitudeFormat),
  notas: optionalField(jsonTextFormat),
});

/** A stop: `dia`, `fecha`, `orden`, `hora_fin` and the transfer distance are calculated. */
export const planStopRecord = defineJsonRecord({
  tipo: requiredField(createJsonEnumFormat(stopKindEnum)),
  ref_id: requiredField(createJsonIdFormat(stopReferenceIdFormat)),
  titulo: requiredField(jsonTextFormat),
  hora_inicio: optionalField(jsonTimeOfDayFormat),
  duracion_min: requiredField(jsonNonNegativeIntegerFormat),
  opciones_ids: optionalField(
    createJsonListFormat(restaurantIdListFormat, {
      expectedDescription: es.jsonFormats.restaurantIdList,
      normalizeItem: (text) => text.toUpperCase(),
    }),
  ),
  plan_b_ref_id: optionalField(placeId),
  traslado_modo: requiredField(createJsonEnumFormat(transferModeEnum)),
  traslado_min: requiredField(jsonNonNegativeIntegerFormat),
  traslado_coste_pp: requiredField(jsonDecimalFormat),
  traslado_detalle: optionalField(jsonTextFormat),
  notas: optionalField(jsonTextFormat),
});

/** A day: `dia_semana`, `amanecer` and `atardecer` are calculated. */
export const planDayRecord = defineJsonRecord({
  fecha: requiredField(jsonIsoDateFormat),
  festivo: requiredField(jsonBooleanFormat),
  eventos: optionalField(jsonTextFormat),
  notas: optionalField(jsonTextFormat),
});

/** A place: `google_maps_url` and `fecha_verificacion` are calculated. */
export const planPlaceRecord = defineJsonRecord({
  id: requiredField(placeId),
  nombre: requiredField(jsonTextFormat),
  categoria: requiredField(createJsonEnumFormat(placeCategoryEnum)),
  descripcion: unverifiableField(jsonTextFormat),
  direccion: unverifiableField(jsonTextFormat),
  lat: unverifiableField(jsonLatitudeFormat),
  lng: unverifiableField(jsonLongitudeFormat),
  horario_dias_viaje: unverifiableField(jsonOpeningHoursFormat),
  cierre_temporal: optionalField(jsonTextFormat),
  cubierto: requiredField(jsonBooleanFormat),
  precio_adulto: unverifiableField(jsonDecimalFormat),
  requiere_reserva: unverifiableField(jsonBooleanFormat),
  url_entradas: optionalField(jsonUrlFormat),
  // Entry slots every so many minutes from the hour: the booking form suggests the nearest one.
  franja_reserva_min: optionalField(jsonNonNegativeIntegerFormat),
  recomendacion: requiredField(createJsonEnumFormat(ticketRecommendationEnum)),
  motivo_recomendacion: optionalField(jsonTextFormat),
  duracion_min: requiredField(jsonNonNegativeIntegerFormat),
  mejor_momento: unverifiableField(createJsonEnumFormat(bestTimeOfDayEnum)),
  // Never suggested for skipping when the day runs late.
  imprescindible: optionalField(jsonBooleanFormat),
  fuente: unverifiableField(jsonUrlFormat),
  campos_sin_verificar: optionalField(jsonColumnNameListFormat),
});

/** A restaurant: `google_maps_url` and `fecha_verificacion` are calculated. */
export const planRestaurantRecord = defineJsonRecord({
  id: requiredField(restaurantId),
  nombre: requiredField(jsonTextFormat),
  momento: requiredField(createJsonEnumFormat(mealMomentEnum)),
  cocina: unverifiableField(jsonTextFormat),
  gama: unverifiableField(createJsonEnumFormat(priceRangeEnum)),
  descripcion: unverifiableField(jsonTextFormat),
  plato_recomendado: unverifiableField(jsonTextFormat),
  direccion: unverifiableField(jsonTextFormat),
  lat: unverifiableField(jsonLatitudeFormat),
  lng: unverifiableField(jsonLongitudeFormat),
  telefono: unverifiableField(jsonPhoneFormat),
  horario_dias_viaje: unverifiableField(jsonOpeningHoursFormat),
  precio_pp_min: unverifiableField(jsonDecimalFormat),
  precio_pp_max: unverifiableField(jsonDecimalFormat),
  reserva: unverifiableField(createJsonEnumFormat(reservationPolicyEnum)),
  url_reserva: optionalField(jsonUrlFormat),
  fuente: unverifiableField(jsonUrlFormat),
  campos_sin_verificar: optionalField(jsonColumnNameListFormat),
});

export const planTransportRecord = defineJsonRecord({
  id: requiredField(createJsonIdFormat(transportIdFormat)),
  tipo: requiredField(createJsonEnumFormat(transportKindEnum)),
  // Only for a card or pass. Optional: a plan without them is still usable.
  nombre: optionalField(jsonTextFormat),
  donde_conseguirlo: optionalField(jsonTextFormat),
  descripcion: requiredField(jsonTextFormat),
  precio: optionalField(jsonDecimalFormat),
  horario: optionalField(jsonTextFormat),
  recomendado: requiredField(jsonBooleanFormat),
  url: optionalField(jsonUrlFormat),
  fuente: optionalField(jsonUrlFormat),
});

export const planPracticalInfoRecord = defineJsonRecord({
  categoria: requiredField(createJsonEnumFormat(practicalInfoCategoryEnum)),
  dato: requiredField(jsonTextFormat),
  fuente: optionalField(jsonUrlFormat),
});

export const planNoticeRecord = defineJsonRecord({
  tipo: requiredField(createJsonEnumFormat(noticeKindEnum)),
  mensaje: requiredField(jsonTextFormat),
  ref_id: optionalField(createJsonIdFormat(noticeReferenceIdFormat)),
});

/** The keys of the plan, in the order they are documented; each one a correction can replace. */
export const PLAN_KEYS = [
  'viaje',
  'dias',
  'lugares',
  'restaurantes',
  'transporte',
  'info_practica',
  'avisos',
] as const;

export type PlanKey = (typeof PLAN_KEYS)[number];

/** Keys a complete plan cannot do without; the others default to an empty list. */
export const REQUIRED_PLAN_KEYS: readonly PlanKey[] = ['viaje', 'dias', 'lugares'];

const listOrEmpty = <Item extends z.ZodType>(item: Item) => z.array(item).optional().default([]);

const planDaySchema = z.object({
  ...planDayRecord.shape,
  // A day without stops (arrival, rest) may leave the list out.
  paradas: z.array(planStopRecord.schema).optional().default([]),
});

/** Validates the whole answer. Issues carry `JsonFieldIssueParams`, or are Zod's own type issues. */
export const planSchema = z.object({
  viaje: planTripRecord.schema,
  dias: z.array(planDaySchema),
  lugares: z.array(planPlaceRecord.schema),
  restaurantes: listOrEmpty(planRestaurantRecord.schema),
  transporte: listOrEmpty(planTransportRecord.schema),
  info_practica: listOrEmpty(planPracticalInfoRecord.schema),
  avisos: listOrEmpty(planNoticeRecord.schema),
});

export type ParsedPlan = z.output<typeof planSchema>;
export type ParsedPlanDay = z.output<typeof planDaySchema>;
export type ParsedPlanStop = ParsedJsonRecord<typeof planStopRecord.fields>;
export type ParsedPlanPlace = ParsedJsonRecord<typeof planPlaceRecord.fields>;
export type ParsedPlanRestaurant = ParsedJsonRecord<typeof planRestaurantRecord.fields>;
