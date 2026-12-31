import type { z } from 'zod';
import { isDayTrip, type PlannedTravel, type TripRequest } from '../../domain/trip';
import { es } from '../../shared/i18n';
import { luggageEnum, travelModeEnum, tripPaceEnum } from '../enums';
import { createListFormat, isoDateFormat, localDateTimeFormat } from '../formats';
import {
  createJsonEnumFormat,
  createJsonIntegerFormat,
  createJsonListFormat,
  jsonBooleanFormat,
  jsonIsoDateFormat,
  jsonLatitudeFormat,
  jsonLongitudeFormat,
  jsonLocalDateTimeFormat,
  jsonTextFormat,
} from './jsonFormats';
import { defineJsonRecord, optionalField, requiredField } from './jsonRecord';

const MAXIMUM_TRAVELERS = 99;

/**
 * What the traveller tells the app in the trip form. The app writes it, so
 * it is never the AI's to get wrong: it goes into the prompt as variables and
 * into the trip as the fields the AI no longer repeats.
 */
export const tripRequestRecord = defineJsonRecord({
  destino: requiredField(jsonTextFormat),
  fecha_inicio: requiredField(jsonIsoDateFormat),
  fecha_fin: requiredField(jsonIsoDateFormat),
  viajeros: requiredField(createJsonIntegerFormat(1, MAXIMUM_TRAVELERS)),
  equipaje: requiredField(createJsonEnumFormat(luggageEnum)),
  // Optional: trips saved before travelling by car existed were all by plane.
  medio_transporte: optionalField(createJsonEnumFormat(travelModeEnum)),
  // Optional: only when flying, and trips saved before it keep the former airport rule.
  control_pasaportes: optionalField(jsonBooleanFormat),
  llegada_fecha_hora: requiredField(jsonLocalDateTimeFormat),
  // Required by plane only, which `tripRequestSchema` checks.
  llegada_aeropuerto: optionalField(jsonTextFormat),
  salida_fecha_hora: requiredField(jsonLocalDateTimeFormat),
  salida_aeropuerto: optionalField(jsonTextFormat),
  // Required unless the trip is a day trip, which `tripRequestSchema` checks.
  aloj_direccion: optionalField(jsonTextFormat),
  // Only on a day trip by car, and even then optional: without it the AI chooses a car park.
  punto_llegada: optionalField(jsonTextFormat),
  // Where the accommodation (or the starting point) is, when picked from the address suggestions.
  aloj_lat: optionalField(jsonLatitudeFormat),
  aloj_lng: optionalField(jsonLongitudeFormat),
  ritmo: requiredField(createJsonEnumFormat(tripPaceEnum)),
  dias_sin_actividades: optionalField(
    createJsonListFormat(createListFormat(isoDateFormat, es.formats.isoDate), {
      expectedDescription: es.formats.isoDate,
    }),
  ),
  imprescindibles: optionalField(jsonTextFormat),
  evitar: optionalField(jsonTextFormat),
  intereses: optionalField(jsonTextFormat),
  excursiones: requiredField(jsonBooleanFormat),
  dieta: optionalField(jsonTextFormat),
  criterio_entradas: optionalField(jsonTextFormat),
  /** The day the prompt was made: the trip's `generado_en` and every `fecha_verificacion`. */
  creada_en: requiredField(jsonIsoDateFormat),
});

const DEFAULT_TRAVEL_MODE = 'flight';

/**
 * The form's JSON; a trip by plane also needs both airports, and a trip of
 * more than one day its accommodation.
 */
export const tripRequestSchema = tripRequestRecord.schema
  .refine(
    (request) =>
      (request.medio_transporte ?? DEFAULT_TRAVEL_MODE) !== 'flight' ||
      (request.llegada_aeropuerto !== undefined && request.salida_aeropuerto !== undefined),
    { path: ['llegada_aeropuerto'] },
  )
  .refine(
    (request) =>
      request.aloj_direccion !== undefined ||
      isDayTrip({ startDate: request.fecha_inicio, endDate: request.fecha_fin }),
    { path: ['aloj_direccion'] },
  );
export type ParsedTripRequest = z.output<typeof tripRequestSchema>;

/** How the traveller gets there and back, from the form's JSON. */
export function toPlannedTravel(parsed: ParsedTripRequest): PlannedTravel {
  const arrivalDateTime = parsed.llegada_fecha_hora;
  const departureDateTime = parsed.salida_fecha_hora;
  if ((parsed.medio_transporte ?? DEFAULT_TRAVEL_MODE) === 'car') {
    return {
      mode: 'car',
      arrival: { dateTime: arrivalDateTime },
      departure: { dateTime: departureDateTime },
    };
  }
  // `tripRequestSchema` makes sure a trip by plane has both airports.
  return {
    mode: 'flight',
    arrival: { dateTime: arrivalDateTime, airport: parsed.llegada_aeropuerto ?? '' },
    departure: { dateTime: departureDateTime, airport: parsed.salida_aeropuerto ?? '' },
  };
}

/** The form as the domain sees it, from its validated JSON. */
export function toTripRequest(parsed: ParsedTripRequest): TripRequest {
  return {
    destination: parsed.destino,
    startDate: parsed.fecha_inicio,
    endDate: parsed.fecha_fin,
    travelerCount: parsed.viajeros,
    luggage: parsed.equipaje,
    hasPassportControl: parsed.control_pasaportes,
    travel: toPlannedTravel(parsed),
    accommodationAddress: parsed.aloj_direccion,
    startingPointAddress: parsed.punto_llegada,
    baseCoordinates:
      parsed.aloj_lat === undefined || parsed.aloj_lng === undefined
        ? undefined
        : { latitude: parsed.aloj_lat, longitude: parsed.aloj_lng },
    pace: parsed.ritmo,
    restDates: parsed.dias_sin_actividades ?? [],
    mustSee: parsed.imprescindibles,
    avoid: parsed.evitar,
    interests: parsed.intereses,
    includesDayTrips: parsed.excursiones,
    diet: parsed.dieta,
    ticketPolicy: parsed.criterio_entradas,
    createdOn: parsed.creada_en,
  };
}

function serializeTravel(travel: PlannedTravel): Readonly<Record<string, unknown>> {
  const { arrival, departure } = travel;
  return {
    medio_transporte: travelModeEnum.format.serialize(travel.mode),
    llegada_fecha_hora: localDateTimeFormat.serialize(arrival.dateTime),
    llegada_aeropuerto: travel.mode === 'flight' ? travel.arrival.airport : null,
    salida_fecha_hora: localDateTimeFormat.serialize(departure.dateTime),
    salida_aeropuerto: travel.mode === 'flight' ? travel.departure.airport : null,
  };
}

/** The `solicitud` saved with a v4 trip: the form, in the contract's Spanish keys. */
export function serializeTripRequest(request: TripRequest): Readonly<Record<string, unknown>> {
  return {
    destino: request.destination,
    fecha_inicio: request.startDate,
    fecha_fin: request.endDate,
    viajeros: request.travelerCount,
    equipaje: luggageEnum.format.serialize(request.luggage),
    control_pasaportes: request.hasPassportControl ?? null,
    ...serializeTravel(request.travel),
    aloj_direccion: request.accommodationAddress ?? null,
    punto_llegada: request.startingPointAddress ?? null,
    aloj_lat: request.baseCoordinates?.latitude ?? null,
    aloj_lng: request.baseCoordinates?.longitude ?? null,
    ritmo: tripPaceEnum.format.serialize(request.pace),
    dias_sin_actividades: request.restDates,
    imprescindibles: request.mustSee ?? null,
    evitar: request.avoid ?? null,
    intereses: request.interests ?? null,
    excursiones: request.includesDayTrips,
    dieta: request.diet ?? null,
    criterio_entradas: request.ticketPolicy ?? null,
    creada_en: request.createdOn,
  };
}
