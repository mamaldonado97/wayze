// The prompt is the contract with the AI, not interface copy: it lives here in Spanish, next to
// the code that generates it, instead of in es.ts (ADR 0012).
import { countDaysBetween, formatTimeOfDay, type LocalDateTime } from '../../../../domain/schedule';
import {
  getRequiredAirportBufferMinutes,
  getTripBase,
  type TripBase,
  type PlannedFlight,
  type TravelMode,
  type TripPace,
  type TripRequest,
} from '../../../../domain/trip';
import {
  buildCoordinatesQuery,
  HILLY_WALK_FACTOR,
  STREET_DETOUR_FACTOR,
  WALKING_SPEED_KMH,
} from '../../../../domain/routing';
import { luggageEnum, PLAN_FORMAT, tripPaceEnum } from '../../../../schema';
import { describePlanStructure, type PlanStructureOptions } from './planFieldGuide';

const NOT_GIVEN = 'sin indicar';
const NO_ACCOMMODATION = 'ninguno, es una excursión de un día';

const DAILY_SCHEDULE_BY_PACE: Readonly<Record<TripPace, string>> = {
  relaxed:
    'empieza entre las 10:00 y las 10:30, con 4-5 paradas y un descanso de 1 h a media tarde, y termina tras la cena',
  normal: 'empieza entre las 09:30 y las 10:00, con 6-8 paradas, y termina tras la cena',
  active:
    'empieza entre las 09:00 y las 09:30, con 8-12 paradas, y termina tras la cena o un evento nocturno',
};

function formatDateTime(dateTime: LocalDateTime): string {
  return `${dateTime.date} ${formatTimeOfDay(dateTime.minutesOfDay)}`;
}

function describeFlight(flight: PlannedFlight): string {
  return `${formatDateTime(flight.dateTime)}, ${flight.airport}`;
}

/** The base's address, with its coordinates when the traveller picked it from the suggestions. */
function describeBaseAddress(address: string, request: TripRequest): string {
  return request.baseCoordinates === undefined
    ? address
    : `${address} (coordenadas ${buildCoordinatesQuery(request.baseCoordinates)})`;
}

/** Luggage, arrival and departure: by car there is no airport and luggage stays in the car. */
function describeTravelData(request: TripRequest): string[] {
  const { travel } = request;
  if (travel.mode === 'car') {
    const hasAccommodation = request.accommodationAddress !== undefined;
    const startingPoint = request.startingPointAddress;
    return [
      '- Medio de transporte: coche',
      `- ${hasAccommodation ? 'Llegada al alojamiento' : 'Llegada al destino'}: ${formatDateTime(travel.arrival.dateTime)}`,
      `- ${hasAccommodation ? 'Salida del alojamiento' : 'Salida de vuelta'}: ${formatDateTime(travel.departure.dateTime)}`,
      ...(!hasAccommodation && startingPoint !== undefined
        ? [`- Punto de llegada: ${describeBaseAddress(startingPoint, request)}`]
        : []),
    ];
  }
  return [
    `- Equipaje: ${luggageEnum.format.serialize(request.luggage)}`,
    `- Llegada: ${describeFlight(travel.arrival)}`,
    `- Salida: ${describeFlight(travel.departure)}`,
  ];
}

function orNotGiven(text: string | undefined): string {
  return text === undefined || text.trim() === '' ? NOT_GIVEN : text;
}

function describeTripData(request: TripRequest): string {
  const dayCount = countDaysBetween(request.startDate, request.endDate) + 1;
  return [
    '## DATOS DEL VIAJE',
    `- Hoy es ${request.createdOn}`,
    `- Destino: ${request.destination}`,
    `- Fechas: ${request.startDate} a ${request.endDate} (${String(dayCount)} ${dayCount === 1 ? 'día' : 'días'})`,
    `- Viajeros: ${String(request.travelerCount)}`,
    ...describeTravelData(request),
    `- Alojamiento: ${request.accommodationAddress === undefined ? NO_ACCOMMODATION : describeBaseAddress(request.accommodationAddress, request)}`,
    `- Ritmo: ${tripPaceEnum.format.serialize(request.pace)}`,
    `- Días sin actividades (solo llegada, salida o descanso): ${request.restDates.length > 0 ? request.restDates.join(', ') : 'ninguno'}`,
    `- Imprescindibles: ${orNotGiven(request.mustSee)}`,
    `- Evitar: ${orNotGiven(request.avoid)}`,
    `- Intereses: ${orNotGiven(request.interests)}`,
    `- Excursiones fuera de la ciudad: ${request.includesDayTrips ? 'sí' : 'no'}`,
    `- Dieta o alergias: ${orNotGiven(request.diet)}`,
    `- Criterio de entradas: ${orNotGiven(request.ticketPolicy)}`,
  ].join('\n');
}

const DAY_TRIP_RULE =
  '- Es una excursión de un día sin alojamiento: no incluyas paradas de tipo "alojamiento".';

const CAR_TIMES_RULE =
  'La "llegada" empieza a la hora de llegada y la "salida", como tarde, a la hora de salida.';

const CAR_ARRIVAL_RULE: Readonly<Record<Exclude<TripBase, 'none'>, string>> = {
  accommodation: `- Se llega y se sale en coche, desde el alojamiento: las paradas "llegada" y "salida" tienen como ref_id ALOJAMIENTO. ${CAR_TIMES_RULE}`,
  startingPoint: `- Se llega y se sale en coche, desde el punto de llegada: las paradas "llegada" y "salida" son allí y tienen como ref_id ALOJAMIENTO. ${CAR_TIMES_RULE}`,
  parking: `- Se llega y se sale en coche: elige un aparcamiento cerca de la ruta, abierto desde la llegada hasta la salida. Las paradas "llegada" y "salida" son en ese aparcamiento y tienen como ref_id ALOJAMIENTO. ${CAR_TIMES_RULE}`,
};

const CAR_RETURN_RULE: Readonly<Record<Exclude<TripBase, 'none'>, string>> = {
  accommodation: 'cada día termina con el coche de vuelta en el alojamiento',
  startingPoint: 'en la "salida" tiene que estar otra vez en el punto de llegada',
  parking: 'en la "salida" tiene que estar otra vez en ese aparcamiento',
};

function describeCarRules(base: Exclude<TripBase, 'none'>): string[] {
  return [
    CAR_ARRIVAL_RULE[base],
    '- Dentro de una población el coche se queda aparcado: entre paradas se va a pie o en transporte público. Usa traslado_modo "coche" para ir a otra población, a un paraje o a un lugar mal comunicado en transporte público.',
    `- El coche está donde se aparcó la última vez: para volver a usarlo hay que regresar a él, y ${CAR_RETURN_RULE[base]}.`,
  ];
}

/** On a day trip with carry-on only there is no accommodation to go back to anyway. */
function describeLuggageRules(request: TripRequest): string[] {
  if (request.luggage === 'checkedBag') {
    return [
      '- Con maleta facturada, si el último día hay actividades antes del vuelo, incluye una consigna cerca de la ruta.',
    ];
  }
  return request.accommodationAddress === undefined
    ? []
    : ['- Con solo equipaje de mano, el último día no se vuelve al alojamiento.'];
}

function describeTravelRules(request: TripRequest): string[] {
  const base = getTripBase(request);
  const dayTripRules = base === 'accommodation' ? [] : [DAY_TRIP_RULE];
  if (base !== 'none' && request.travel.mode === 'car') {
    return [...describeCarRules(base), ...dayTripRules];
  }
  const bufferMinutes = getRequiredAirportBufferMinutes(request);
  return [
    `- Hay que estar en el aeropuerto ${String(bufferMinutes)} min antes de la salida del vuelo: la parada "salida" empieza a esa hora como tarde.`,
    ...describeLuggageRules(request),
    ...dayTripRules,
  ];
}

const DEPARTURE_FOR_SCHEDULE: Readonly<Record<TravelMode, string>> = {
  flight: 'a la salida hacia el aeropuerto',
  car: 'a la hora de salida',
};

const TAXI_AIRPORT_CASE: Readonly<Record<TravelMode, string>> = {
  flight: 'para el aeropuerto de noche o ',
  car: 'o ',
};

/** Without it, nobody knows how long the first leg of the morning takes nor when to set off. */
const DAY_START_RULE =
  '- Cada día con actividades empieza con una parada "alojamiento" de 0 min, a la hora de salir, con el traslado hasta la siguiente. El día de la llegada no: empieza con la "llegada".';

const ARRIVAL_AND_DEPARTURE_DURATION: Readonly<Record<TravelMode, string>> = {
  flight:
    'La llegada dura lo que se tarda en salir del aeropuerto (desembarque, control de pasaportes si lo hay y recogida de maletas si se facturan); la salida, hasta la hora del vuelo.',
  car: 'La llegada dura lo que se tarda en aparcar y dejar el equipaje; la salida, 0.',
};

function describeDurations(travelMode: TravelMode): string[] {
  return [
    '## DURACIONES',
    '- Visitas: el tiempo real, con las colas y el control de seguridad.',
    '- Comidas: desayuno 30-45 min, comida 60-90 y cena 75-120.',
    `- ${ARRIVAL_AND_DEPARTURE_DURATION[travelMode]}`,
    '- Margen: reparte 20-30 min al día dentro de las duraciones y deja además 10-15 min libres antes de cada entrada o mesa que haya que reservar (también las que solo recomiendes), del atardecer en un mirador y de cada evento. Pon en todas ellas hora_inicio.',
  ];
}

const PERCENT = 100;
const HILLY_WALK_EXTRA_PERCENT = Math.round((HILLY_WALK_FACTOR - 1) * PERCENT);

// In the prompt's Spanish, decimals take a comma.
function formatDecimal(value: number): string {
  return String(value).replace('.', ',');
}

function describeRules(request: TripRequest): string {
  return [
    '## REGLAS FIJAS',
    ...describeTravelRules(request),
    ...(request.accommodationAddress === undefined ? [] : [DAY_START_RULE]),
    '- 3 opciones por cada desayuno, comida y cena, mezclando gamas: al menos una económica y no más de una alta. A una merienda le basta una.',
    '- Nunca incluyas lugares de la lista "Evitar".',
    '- Cada lugar se visita una sola vez en todo el viaje: no lo repitas otro día ni a otra hora, tampoco para ver el atardecer. Dedica ese tiempo a otro lugar.',
    '',
    '## HORARIO DE CADA DÍA',
    `Con ritmo ${tripPaceEnum.format.serialize(request.pace)}, el día ${DAILY_SCHEDULE_BY_PACE[request.pace]}.`,
    `Ajústalo a los horarios de apertura, a los horarios de comida locales, a la hora del atardecer (miradores y paseos antes de anochecer, lo iluminado después), a una llegada tardía la noche anterior y ${DEPARTURE_FOR_SCHEDULE[request.travel.mode]}. No pases de unas 13 h de actividad al día.`,
    'Para ver el atardecer, elige un sitio orientado hacia donde se pone el sol en esas fechas y desde el que se vea ponerse (un mirador que mira al este solo ve la luz en las fachadas). Si el que mejor encaja en la ruta no lo está, dilo en las notas de la parada. Esa parada empieza antes de que se ponga el sol y termina al menos 10 min después.',
    '',
    ...describeDurations(request.travel.mode),
    '',
    '## TRANSPORTE EN CADA TRAMO',
    '- A pie si son 20 min o menos; hasta 30 si el paseo tiene interés propio o el transporte público ahorra menos de 10 min.',
    `- En los demás casos, transporte público${request.travel.mode === 'car' ? ' (o coche, según las REGLAS FIJAS)' : ''}. Cuenta la espera media, los transbordos (+5 min cada uno) y los tramos a pie.`,
    `- Taxi/VTC si el transporte público está cerrado o pasa poco a esa hora, si ahorra 20 min o más, ${TAXI_AIRPORT_CASE[request.travel.mode]}cuando el margen es justo.`,
    `- A pie, nunca menos que la distancia en línea recta × ${formatDecimal(STREET_DETOUR_FACTOR)} a ${formatDecimal(WALKING_SPEED_KMH)} km/h, y un ${String(HILLY_WALK_EXTRA_PERCENT)} % más en todos los tramos si terreno es "cuestas"; si la ruta real es más larga, usa la real. La app alarga los tramos a pie más cortos. En taxi/VTC cuenta el tráfico de esa hora y 5 min de espera.`,
    '- Comprueba recorridos, horarios y desvíos vigentes (obras, líneas suspendidas).',
  ].join('\n');
}

const TRAFFIC_ZONES = 'y si hay zonas de tráfico restringido o de bajas emisiones';
const PARKING_ON_THE_WAY =
  'Haz lo mismo con cada parada a la que se llegue en coche, con el horario del aparcamiento.';

const TRAVEL_RESEARCH: Readonly<Record<TravelMode, string>> = {
  flight: '8. Llegada y salida: el trayecto entre aeropuerto y alojamiento según la hora.',
  car: `8. Coche: dónde aparcar cerca del alojamiento, su precio por día ${TRAFFIC_ZONES}. ${PARKING_ON_THE_WAY}`,
};

/** On a day trip there is no accommodation: what to research about arriving and leaving instead. */
const DAY_TRIP_TRAVEL_RESEARCH: Readonly<Record<Exclude<TripBase, 'accommodation'>, string>> = {
  none: '8. Llegada y salida: el trayecto entre el aeropuerto y la primera y la última parada según la hora.',
  startingPoint: `8. Coche: dónde aparcar cerca del punto de llegada, su precio y su horario, ${TRAFFIC_ZONES}. ${PARKING_ON_THE_WAY}`,
  parking: `8. Coche: dónde aparcar cerca de la ruta, su precio y su horario, ${TRAFFIC_ZONES}. ${PARKING_ON_THE_WAY}`,
};

function describeResearch({ travelMode, base }: PlanStructureOptions): string {
  return [
    '## INVESTIGACIÓN (con búsquedas web actuales)',
    '1. Fechas: festivos locales y nacionales, eventos con su horario de cada día y la hora del atardecer en esas fechas.',
    '2. Lugares: en la web oficial o en al menos 2 fuentes recientes, el horario de cada fecha del viaje, la última admisión, días de cierre, precio de adulto, si exige reserva y la URL oficial de entradas. Si las fuentes discrepan, manda la oficial y añade un aviso. Copia las coordenadas de la ficha de cada lugar y restaurante (OpenStreetMap, Wikipedia o Google Maps); no las escribas de memoria.',
    '3. Cierres temporales: busca noticias de los últimos 12 meses sobre obras o cierres parciales de cada lugar ("cerrado por obras", "reabre", en el idioma local).',
    '4. Entradas: para cada lugar de pago, decide pagar o exterior según el criterio de entradas y justifícalo en una frase.',
    '5. Pase turístico: si existe, compara su precio con las entradas recomendadas más los traslados en transporte público, y recógelo en transporte como "pase turístico".',
    '6. Plan B por lluvia: para cada parada al aire libre, un lugar cubierto a 15 min o menos, abierto a esa hora y que no se visite en ninguna otra parada del viaje. Si no lo hay, omítelo.',
    '7. Comidas: 3 opciones a 10 min o menos a pie de la parada anterior o de la siguiente, no en otro barrio, que abran ESE día con la cocina abierta a ESA hora, respetando la dieta. Vale para las 3, no solo para la principal.',
    base === 'accommodation' ? TRAVEL_RESEARCH[travelMode] : DAY_TRIP_TRAVEL_RESEARCH[base],
    '9. Información práctica: transporte, apps de VTC, zonas con carteristas, propinas, enchufes, emergencias y calzado.',
    '10. Tarjeta o bono de transporte: comprueba si para los traslados del plan hace falta o compensa una tarjeta recargable o un bono. Si es así, recoge en transporte el que más conviene como "tarjeta", con recomendado true, su nombre, su precio y dónde se consigue. Si se puede pagar a bordo o con tarjeta bancaria sin pagar más, no lo incluyas.',
  ].join('\n');
}

function describeFormat(options: PlanStructureOptions): string {
  return [
    '## FORMATO DE LA RESPUESTA (obligatorio)',
    '- Responde SOLO con un bloque ```json que contenga un único objeto JSON válido. Nada de texto fuera del bloque.',
    `- La primera clave es "formato": "${PLAN_FORMAT}". Después, en este orden: viaje, lugares, restaurantes, dias, transporte, info_practica y avisos. Los días van después de los lugares y restaurantes para que cuadren con sus horarios.`,
    '- No escribas lo que calcula la app: horas de fin, día de la semana, amanecer y atardecer, enlaces de mapas, distancias, número de día ni orden de las paradas.',
    '- Entrega siempre el plan completo: todos los días con sus visitas y sus comidas. Si no puedes contrastar un dato [verificable], escribe null en ese dato, pero no quites la parada, el restaurante ni el día.',
    '- Nunca escribas textos de relleno como "VERIFICAR", "N/A" o "?".',
    '- Horas en formato 24 h; si un sitio cierra a medianoche, escribe 24:00.',
    '- Si la respuesta se corta, cuando te escriban "continúa" sigue exactamente desde el último carácter, sin repetir nada.',
    '',
    describePlanStructure(options),
  ].join('\n');
}

const DEPARTURE_CHECK: Readonly<Record<TravelMode, string>> = {
  flight: '4. Se llega al aeropuerto con la antelación de la regla.',
  car: '4. La parada "salida" empieza como tarde a la hora de salida.',
};

function describeFinalChecks(travelMode: TravelMode): string {
  return [
    '## COMPROBACIONES FINALES (repásalas antes de responder)',
    '1. Simula el reloj de cada día, parada a parada: hora de inicio + duracion_min + traslado_min = la hora más temprana de la siguiente, también en las paradas sin hora_inicio. Haz las comprobaciones 2 a 4 con esas horas.',
    '2. Ninguna visita ni comida cae en día u hora de cierre ni en un cierre temporal, contando su duración entera, y nadie entra después de la última admisión.',
    '3. Cada hora_inicio que escribas es posterior al final de la parada anterior más su traslado.',
    DEPARTURE_CHECK[travelMode],
    '5. Todos los ref_id, opciones_ids y plan_b_ref_id existen en lugares o restaurantes.',
    '6. Cada valor de una lista cerrada es exactamente uno de los permitidos.',
    '7. Ningún lugar aparece en dos paradas, y quien va a ver el atardecer sigue allí 10 min después de la puesta de sol.',
    '8. Las 3 opciones de cada comida están cerca de esa parada y con la cocina abierta a esa hora.',
    ...(travelMode === 'car'
      ? ['9. Cada tramo en coche sale de donde el coche quedó aparcado.']
      : []),
  ].join('\n');
}

/**
 * The prompt for the AI, from the trip form: who it is, the trip's data, the
 * planning rules and the exact JSON to answer with. The structure is written
 * from the v4 contracts themselves, so the prompt and the validator agree.
 */
export function buildTripPrompt(request: TripRequest): string {
  const travelMode = request.travel.mode;
  const options: PlanStructureOptions = {
    travelMode,
    base: getTripBase(request),
    isBaseLocated: request.baseCoordinates !== undefined,
  };
  return [
    'Eres un planificador de viajes meticuloso. Investiga el destino y devuelve el plan del viaje como un objeto JSON que una app leerá de forma automática. Todo dato debe estar contrastado con fuentes actuales: nunca inventes. Responde en español.',
    describeTripData(request),
    describeRules(request),
    describeResearch(options),
    describeFormat(options),
    describeFinalChecks(travelMode),
  ].join('\n\n');
}
