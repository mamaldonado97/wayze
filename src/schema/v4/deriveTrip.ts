import {
  buildGoogleMapsPlaceUrl,
  correctImpossibleWalk,
  estimateShortWalkMinutes,
  estimateTransferDistanceMeters,
  type PlannedLeg,
} from '../../domain/routing';
import {
  calculateSolarTimes,
  getWeekdayOfIsoDate,
  listIsoDatesBetween,
  getMinutesSinceDate,
  measureDayTimeMisses,
  MEAL_CLOSING_MARGIN_MINUTES,
  scheduleDayStops,
  MINUTES_PER_DAY,
  type IsoDate,
  type LocalDateTime,
  type OpeningHoursByDate,
  type DayTimeMisses,
  type OpeningInterval,
  type PlannedStopTiming,
} from '../../domain/schedule';
import {
  getDepartureBufferMinutes,
  getRequiredAirportBufferMinutes,
  getTripBase,
  type Coordinates,
  type GuideSection,
  type ItineraryStop,
  type Place,
  type Restaurant,
  type Transfer,
  type Trip,
  type TripDay,
  type TripBase,
  type TripNotice,
  type TripOverview,
  type Terrain,
  type TravelMode,
  type TripTravel,
} from '../../domain/trip';
import { es, EURO } from '../../shared/i18n';
import { fail, succeed, type Result } from '../../shared/lib';
import { GUIDE_SECTION_TOPICS_IN_ORDER } from '../enums';
import { ACCOMMODATION_ID, ARRIVAL_AIRPORT_ID, DEPARTURE_AIRPORT_ID } from '../ids';
import type { SectionName } from '../sectionDefinition';
import type { ParsedGuidePlace } from './guideContract';
import type { JsonFieldMap } from './jsonRecord';
import {
  planPlaceRecord,
  planRestaurantRecord,
  type ParsedPlan,
  type ParsedPlanDay,
  type ParsedPlanPlace,
  type ParsedPlanRestaurant,
  type ParsedPlanStop,
} from './planContract';
import { toPlannedTravel, type ParsedTripRequest } from './requestContract';

export const V4_SCHEMA_VERSION = '4';

/** Where a value sits in the pasted JSON, as keys and list positions from its root. */
export type JsonPath = readonly (string | number)[];

/** For each section of the domain trip, the JSON path of each of its rows (1-based rows). */
export type RowPathIndex = ReadonlyMap<SectionName, readonly JsonPath[]>;

export interface DerivedTrip {
  readonly trip: Trip;
  readonly rowPaths: RowPathIndex;
}

/** A day whose first stop has no `hora_inicio`, so no time of that day can be worked out. */
export interface DayStartTimeMissing {
  readonly kind: 'dayStartTimeMissing';
  readonly path: JsonPath;
  readonly date: IsoDate;
}

export interface DerivationInput {
  readonly request: ParsedTripRequest;
  readonly plan: ParsedPlan;
  readonly guide?: readonly ParsedGuidePlace[] | undefined;
  /**
   * Keep the arrival time and the walks as the AI wrote them, for trips saved
   * before the app corrected them.
   */
  readonly keepsWrittenTimes?: boolean | undefined;
}

function toCoordinates(latitude: number, longitude: number): Coordinates {
  return { latitude, longitude };
}

function toOptionalCoordinates(
  latitude: number | undefined,
  longitude: number | undefined,
): Coordinates | undefined {
  return latitude === undefined || longitude === undefined
    ? undefined
    : toCoordinates(latitude, longitude);
}

interface AccommodationLocation {
  readonly coordinates: Coordinates;
  /** No coordinates came with the plan; these are the middle of the trip's places. */
  readonly isApproximate: boolean;
}

function averageOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Where the accommodation (the trip's base) is: as picked in the form, or as
 * the AI placed it. Without either, the middle of the places to visit (or the
 * arrival airport, with none located) stands in for it: close enough for sunrise
 * and sunset, and the trip says it is approximate.
 */
function locateAccommodation({ request, plan }: DerivationInput): AccommodationLocation {
  if (request.aloj_lat !== undefined && request.aloj_lng !== undefined) {
    return { coordinates: toCoordinates(request.aloj_lat, request.aloj_lng), isApproximate: false };
  }
  const trip = plan.viaje;
  if (trip.aloj_lat !== undefined && trip.aloj_lng !== undefined) {
    return { coordinates: toCoordinates(trip.aloj_lat, trip.aloj_lng), isApproximate: false };
  }
  const placeCoordinates = plan.lugares.flatMap(
    (place) => toOptionalCoordinates(place.lat, place.lng) ?? [],
  );
  if (placeCoordinates.length === 0) {
    const arrivalAirport = toOptionalCoordinates(trip.llegada_lat, trip.llegada_lng);
    return { coordinates: arrivalAirport ?? toCoordinates(0, 0), isApproximate: true };
  }
  const coordinates = toCoordinates(
    averageOf(placeCoordinates.map((point) => point.latitude)),
    averageOf(placeCoordinates.map((point) => point.longitude)),
  );
  return { coordinates, isApproximate: true };
}

/** The form's travel, with what the AI found out about the airports when flying. */
function buildTravel({ request, plan }: DerivationInput): TripTravel {
  const planned = toPlannedTravel(request);
  if (planned.mode === 'car') {
    return planned;
  }
  const trip = plan.viaje;
  return {
    mode: 'flight',
    arrival: {
      ...planned.arrival,
      terminal: trip.llegada_terminal,
      coordinates: toOptionalCoordinates(trip.llegada_lat, trip.llegada_lng),
    },
    departure: {
      ...planned.departure,
      terminal: trip.salida_terminal,
      coordinates: toOptionalCoordinates(trip.salida_lat, trip.salida_lng),
    },
    airportBufferMinutes: getRequiredAirportBufferMinutes({
      luggage: request.equipaje,
      hasPassportControl: request.control_pasaportes,
    }),
  };
}

function buildOverview(input: DerivationInput, accommodation: AccommodationLocation): TripOverview {
  const { request, plan } = input;
  const trip = plan.viaje;
  return {
    destination: request.destino,
    country: trip.pais,
    startDate: request.fecha_inicio,
    endDate: request.fecha_fin,
    travelerCount: request.viajeros,
    luggage: request.equipaje,
    accommodationAddress: request.aloj_direccion,
    startingPointAddress: request.punto_llegada,
    accommodationCoordinates: accommodation.coordinates,
    travel: buildTravel(input),
    pace: request.ritmo,
    terrain: trip.terreno ?? 'flat',
    currency: trip.moneda,
    unitsPerEuro: trip.moneda === EURO ? undefined : trip.tipo_cambio_eur,
    timeZone: trip.zona_horaria,
    language: trip.idioma,
    notes: trip.notas,
  };
}

function buildTripDay(day: ParsedPlanDay, overview: TripOverview): TripDay {
  const solarTimes = calculateSolarTimes({
    date: day.fecha,
    latitude: overview.accommodationCoordinates.latitude,
    longitude: overview.accommodationCoordinates.longitude,
    timeZone: overview.timeZone,
  });
  return {
    date: day.fecha,
    weekday: getWeekdayOfIsoDate(day.fecha),
    isHoliday: day.festivo,
    events: day.eventos,
    sunrise: solarTimes?.sunrise,
    sunset: solarTimes?.sunset,
    notes: day.notas,
  };
}

/** The fields listed as unverified plus the verifiable ones left empty without saying so. */
function listUnverifiedFields(
  record: { readonly fields: JsonFieldMap; readonly fieldNames: readonly string[] },
  parsed: ParsedPlanPlace | ParsedPlanRestaurant,
): string[] {
  const listed = parsed.campos_sin_verificar ?? [];
  const values: Readonly<Record<string, unknown>> = parsed;
  const emptyVerifiable = record.fieldNames.filter(
    (fieldName) =>
      record.fields[fieldName]?.presence === 'unverifiable' &&
      values[fieldName] === undefined &&
      !listed.includes(fieldName),
  );
  return [...listed, ...emptyVerifiable];
}

function buildPlace(place: ParsedPlanPlace, verifiedOn: IsoDate): Place {
  const coordinates = toOptionalCoordinates(place.lat, place.lng);
  return {
    id: place.id,
    name: place.nombre,
    category: place.categoria,
    description: place.descripcion,
    address: place.direccion,
    coordinates,
    googleMapsUrl: coordinates && buildGoogleMapsPlaceUrl(coordinates),
    openingHours: place.horario_dias_viaje,
    temporaryClosure: place.cierre_temporal,
    isIndoor: place.cubierto,
    adultPrice: place.precio_adulto,
    requiresReservation: place.requiere_reserva,
    ticketsUrl: place.url_entradas,
    // Zero minutes between slots means no slots.
    entrySlotMinutes: place.franja_reserva_min === 0 ? undefined : place.franja_reserva_min,
    recommendation: place.recomendacion,
    recommendationReason: place.motivo_recomendacion,
    durationMinutes: place.duracion_min,
    bestTime: place.mejor_momento,
    isMustSee: place.imprescindible ?? false,
    sourceUrl: place.fuente,
    verifiedOn,
    unverifiedFields: listUnverifiedFields(planPlaceRecord, place),
  };
}

function buildRestaurant(restaurant: ParsedPlanRestaurant, verifiedOn: IsoDate): Restaurant {
  const coordinates = toOptionalCoordinates(restaurant.lat, restaurant.lng);
  return {
    id: restaurant.id,
    name: restaurant.nombre,
    mealMoment: restaurant.momento,
    cuisine: restaurant.cocina,
    priceRange: restaurant.gama,
    description: restaurant.descripcion,
    recommendedDish: restaurant.plato_recomendado,
    address: restaurant.direccion,
    coordinates,
    googleMapsUrl: coordinates && buildGoogleMapsPlaceUrl(coordinates),
    phone: restaurant.telefono,
    openingHours: restaurant.horario_dias_viaje,
    minimumPricePerPerson: restaurant.precio_pp_min,
    maximumPricePerPerson: restaurant.precio_pp_max,
    reservation: restaurant.reserva,
    reservationUrl: restaurant.url_reserva,
    sourceUrl: restaurant.fuente,
    verifiedOn,
    unverifiedFields: listUnverifiedFields(planRestaurantRecord, restaurant),
  };
}

interface GuideRows {
  readonly sections: GuideSection[];
  readonly paths: JsonPath[];
}

function buildGuideRows(guide: readonly ParsedGuidePlace[]): GuideRows {
  const sections: GuideSection[] = [];
  const paths: JsonPath[] = [];
  guide.forEach((guidePlace, placeIndex) => {
    guidePlace.apartados.forEach((text, sectionIndex) => {
      const topic = GUIDE_SECTION_TOPICS_IN_ORDER[sectionIndex];
      if (topic !== undefined) {
        sections.push({ placeId: guidePlace.lugar_id, order: sectionIndex + 1, topic, text });
        paths.push(['guia', placeIndex, 'apartados', sectionIndex]);
      }
    });
  });
  return { sections, paths };
}

function optionalEntry(id: string, coordinates: Coordinates | undefined): [string, Coordinates][] {
  return coordinates === undefined ? [] : [[id, coordinates]];
}

/** Coordinates of whatever a `ref_id` points at, to estimate transfer distances. */
function buildCoordinatesIndex(params: {
  readonly plan: ParsedPlan;
  readonly accommodation: AccommodationLocation;
  readonly places: readonly Place[];
  readonly restaurants: readonly Restaurant[];
}): ReadonlyMap<string, Coordinates> {
  const trip = params.plan.viaje;
  return new Map<string, Coordinates>([
    [ACCOMMODATION_ID, params.accommodation.coordinates],
    ...optionalEntry(ARRIVAL_AIRPORT_ID, toOptionalCoordinates(trip.llegada_lat, trip.llegada_lng)),
    ...optionalEntry(DEPARTURE_AIRPORT_ID, toOptionalCoordinates(trip.salida_lat, trip.salida_lng)),
    ...[...params.places, ...params.restaurants].flatMap((location) =>
      optionalEntry(location.id, location.coordinates),
    ),
  ]);
}

/** The `salida` stop must start this long before the departure, at the latest. */
interface DepartureDeadline {
  readonly dateTime: LocalDateTime;
  readonly bufferMinutes: number;
}

/** The places worth seeing at sunset, and when the sun sets each day. */
interface SunsetVisits {
  readonly placeIds: ReadonlySet<string>;
  readonly sunsetByDate: ReadonlyMap<IsoDate, number>;
}

/** A lunch that has to wait longer than this for the kitchen is no longer lunch. */
const MAXIMUM_MEAL_WAIT_MINUTES = 90;
/** What a visit nobody has booked may start late, rather than asking the AI again. */
const LATE_VISIT_TOLERANCE_MINUTES = 10;

interface DayStopsContext {
  readonly travelMode: TravelMode;
  readonly day: ParsedPlanDay;
  readonly dayIndex: number;
  readonly dayNumber: number;
  readonly request: ParsedTripRequest;
  readonly keepsWrittenTimes: boolean;
  readonly terrain: Terrain;
  readonly departure: DepartureDeadline;
  readonly coordinatesById: ReadonlyMap<string, Coordinates>;
  readonly isBaseApproximate: boolean;
  readonly openingHoursById: ReadonlyMap<string, OpeningHoursByDate>;
  readonly sunsetVisits: SunsetVisits;
  /** Places with neither a booking nor a start time of their own. */
  readonly unbookedPlaceIds: ReadonlySet<string>;
}

/** Opening hours of what each stop visits; places seen only from outside are left out. */
function buildOpeningHoursIndex(params: {
  readonly places: readonly Place[];
  readonly restaurants: readonly Restaurant[];
}): ReadonlyMap<string, OpeningHoursByDate> {
  const visitedInside = params.places.filter((place) => place.recommendation !== 'exteriorOnly');
  return new Map(
    [...visitedInside, ...params.restaurants].flatMap((location) =>
      location.openingHours === undefined ? [] : [[location.id, location.openingHours] as const],
    ),
  );
}

/** When the stop's place (or a meal's planned restaurant) is open that day; `undefined` if unknown. */
function getOpeningIntervals(
  stop: ParsedPlanStop,
  context: DayStopsContext,
): readonly OpeningInterval[] | undefined {
  const hours = context.openingHoursById
    .get(stop.ref_id)
    ?.find((entry) => entry.date === context.day.fecha)?.hours;
  if (hours === undefined || hours.kind === 'openAllDay') {
    return undefined;
  }
  return hours.kind === 'closed' ? [] : hours.intervals;
}

/** The arrival stop takes the form's time, whatever the AI wrote: the app knows when they land. */
function getFixedStartTime(stop: ParsedPlanStop, context: DayStopsContext) {
  const arrival = context.request.llegada_fecha_hora;
  const isArrivalOnItsDay = stop.tipo === 'arrival' && arrival.date === context.day.fecha;
  const formTime = isArrivalOnItsDay ? arrival.minutesOfDay : undefined;
  return context.keepsWrittenTimes
    ? (stop.hora_inicio ?? formTime)
    : (formTime ?? stop.hora_inicio);
}

const AIRPORT_IDS: readonly string[] = [ARRIVAL_AIRPORT_ID, DEPARTURE_AIRPORT_ID];

/**
 * What a stop points at. By car there is no airport: arriving and leaving
 * happen at the accommodation, even if the AI wrote an airport out of habit.
 */
function resolveReferenceId(referenceId: string, travelMode: TravelMode): string {
  return travelMode === 'car' && AIRPORT_IDS.includes(referenceId) ? ACCOMMODATION_ID : referenceId;
}

/** The transfer after the last stop of a day goes back to the accommodation (v3 rule). */
function estimateDistanceAfter(stopIndex: number, context: DayStopsContext): number {
  const stops = context.day.paradas;
  const stop = stops[stopIndex];
  if (stop === undefined || stop.traslado_modo === 'none') {
    return 0;
  }
  const nextReferenceId = stops[stopIndex + 1]?.ref_id ?? ACCOMMODATION_ID;
  const from = context.coordinatesById.get(resolveReferenceId(stop.ref_id, context.travelMode));
  const to = context.coordinatesById.get(resolveReferenceId(nextReferenceId, context.travelMode));
  return from === undefined || to === undefined ? 0 : estimateTransferDistanceMeters(from, to);
}

/** Where the walk after a stop starts and ends, when the app can tell and may correct it. */
function findWalkEnds(
  stopIndex: number,
  context: DayStopsContext,
): { readonly from: Coordinates; readonly to: Coordinates } | undefined {
  const [stop, next] = context.day.paradas.slice(stopIndex, stopIndex + 2);
  if (stop === undefined || next === undefined || context.keepsWrittenTimes) {
    return undefined;
  }
  const [fromId, toId] = [stop.ref_id, next.ref_id].map((id) =>
    resolveReferenceId(id, context.travelMode),
  );
  if (context.isBaseApproximate && [fromId, toId].includes(ACCOMMODATION_ID)) {
    return undefined;
  }
  const from = context.coordinatesById.get(fromId ?? '');
  const to = context.coordinatesById.get(toId ?? '');
  return from === undefined || to === undefined ? undefined : { from, to };
}

/** The walk after a stop, put right when the AI's minutes are impossible. */
function findCorrectedWalk(stopIndex: number, context: DayStopsContext): PlannedLeg | undefined {
  const stop = context.day.paradas[stopIndex];
  const ends = findWalkEnds(stopIndex, context);
  return stop === undefined || ends === undefined
    ? undefined
    : correctImpossibleWalk(
        { mode: stop.traslado_modo, minutes: stop.traslado_min },
        ends.from,
        ends.to,
      );
}

function buildTransfer(
  stop: ParsedPlanStop,
  stopIndex: number,
  context: DayStopsContext,
): Transfer {
  const correctedWalk = findCorrectedWalk(stopIndex, context);
  return {
    mode: correctedWalk?.mode ?? stop.traslado_modo,
    minutes: correctedWalk?.minutes ?? stop.traslado_min,
    distanceMeters: estimateDistanceAfter(stopIndex, context),
    costPerPerson: stop.traslado_coste_pp,
    detail: stop.traslado_detalle,
    isEstimated: correctedWalk !== undefined,
  };
}

function canStartLate(stop: ParsedPlanStop, context: DayStopsContext): boolean {
  return (
    stop.tipo === 'accommodation' ||
    (stop.tipo === 'activity' && context.unbookedPlaceIds.has(stop.ref_id))
  );
}

function buildStopTimings(
  transfers: readonly Transfer[],
  context: DayStopsContext,
): PlannedStopTiming[] {
  return context.day.paradas.map((stop, stopIndex) => ({
    fixedStartTime: getFixedStartTime(stop, context),
    durationMinutes: stop.duracion_min,
    transferMinutes: transfers[stopIndex]?.minutes ?? stop.traslado_min,
    openingIntervals: getOpeningIntervals(stop, context),
    isFixedTimeFlexible: stop.tipo === 'meal',
    closingMarginMinutes: stop.tipo === 'meal' ? MEAL_CLOSING_MARGIN_MINUTES : 0,
    // Trips saved before this limit may count on a longer wait.
    maximumWaitMinutes: context.keepsWrittenTimes ? undefined : MAXIMUM_MEAL_WAIT_MINUTES,
    lateToleranceMinutes: canStartLate(stop, context) ? LATE_VISIT_TOLERANCE_MINUTES : 0,
    latestStartTime: getLatestStartTime(stop, context),
  }));
}

/**
 * When a stop must start at the latest: the departure, its buffer before the
 * flight or the drive; a visit for the sunset, the sunset.
 */
function getLatestStartTime(stop: ParsedPlanStop, context: DayStopsContext): number | undefined {
  if (stop.tipo === 'departure') {
    return (
      getMinutesSinceDate(context.departure.dateTime, context.day.fecha) -
      context.departure.bufferMinutes
    );
  }
  const { placeIds, sunsetByDate } = context.sunsetVisits;
  return stop.tipo === 'activity' && placeIds.has(stop.ref_id)
    ? sunsetByDate.get(context.day.fecha)
    : undefined;
}

function isNoWorse(misses: DayTimeMisses, missesNow: DayTimeMisses): boolean {
  return (
    misses.lateMinutes <= missesNow.lateMinutes &&
    misses.stopsOutsideOpeningHours <= missesNow.stopsOutsideOpeningHours
  );
}

/**
 * The longest walk, from `transfer.minutes` up to `minutes`, with which the
 * day misses its times no more than the plan as it is: no fixed time,
 * departure or sunset reached later, no stop more left when its place is closed.
 */
function findLongestFittingWalk(params: {
  readonly transfers: readonly Transfer[];
  readonly stopIndex: number;
  readonly minutes: number;
  readonly context: DayStopsContext;
}): number {
  const { transfers, stopIndex, context } = params;
  const planned = transfers[stopIndex]?.minutes ?? 0;
  const missesNow = measureDayTimeMisses(buildStopTimings(transfers, context));
  for (let candidate = params.minutes; candidate > planned; candidate -= 1) {
    const withCandidate = transfers.map((transfer, index) =>
      index === stopIndex ? { ...transfer, minutes: candidate } : transfer,
    );
    if (isNoWorse(measureDayTimeMisses(buildStopTimings(withCandidate, context)), missesNow)) {
      return candidate;
    }
  }
  return planned;
}

/**
 * The walks the AI made shorter than the prompt's rule (slopes included),
 * lengthened in order, each as far as the day's times allow (see
 * {@link findLongestFittingWalk}): the app's guess never makes a plan miss
 * what it reached. Not marked as estimated: the AI's minutes are an estimate
 * too, and the walk keeps its distance and detail on screen.
 */
function lengthenShortWalks(transfers: readonly Transfer[], context: DayStopsContext): Transfer[] {
  return context.day.paradas.reduce<Transfer[]>(
    (lengthened, _stop, stopIndex) => {
      const transfer = lengthened[stopIndex];
      const ends = findWalkEnds(stopIndex, context);
      const minutes =
        transfer === undefined || transfer.isEstimated || ends === undefined
          ? undefined
          : estimateShortWalkMinutes({ leg: transfer, ...ends, terrain: context.terrain });
      if (transfer === undefined || minutes === undefined) {
        return lengthened;
      }
      const fitting = findLongestFittingWalk({
        transfers: lengthened,
        stopIndex,
        minutes,
        context,
      });
      return fitting === transfer.minutes
        ? lengthened
        : lengthened.map((leg, index) =>
            index === stopIndex ? { ...leg, mode: 'walk', minutes: fitting } : leg,
          );
    },
    [...transfers],
  );
}

function buildDayStops(context: DayStopsContext): Result<ItineraryStop[], DayStartTimeMissing> {
  const stops = context.day.paradas;
  const transfers = lengthenShortWalks(
    stops.map((stop, stopIndex) => buildTransfer(stop, stopIndex, context)),
    context,
  );
  const schedule = scheduleDayStops(buildStopTimings(transfers, context));
  if (!schedule.ok) {
    return fail({
      kind: 'dayStartTimeMissing',
      path: ['dias', context.dayIndex, 'paradas', 0, 'hora_inicio'],
      date: context.day.fecha,
    });
  }
  return succeed(
    stops.map((stop, stopIndex) => {
      const startTime = schedule.value[stopIndex] ?? 0;
      return {
        dayNumber: context.dayNumber,
        date: context.day.fecha,
        order: stopIndex + 1,
        startTime,
        endTime: (startTime + stop.duracion_min) % MINUTES_PER_DAY,
        durationMinutes: stop.duracion_min,
        kind: stop.tipo,
        refId: resolveReferenceId(stop.ref_id, context.travelMode),
        title: stop.titulo,
        // A meal with no alternatives (a snack, say) still offers its own restaurant.
        mealOptionIds: stop.opciones_ids ?? (stop.tipo === 'meal' ? [stop.ref_id] : []),
        rainPlanPlaceId: stop.plan_b_ref_id,
        transferToNext: transfers[stopIndex] ?? buildTransfer(stop, stopIndex, context),
        notes: stop.notas,
      };
    }),
  );
}

/** Being at the accommodation is never a visit: some AIs call it `actividad`, which says the same. */
function correctStopKind(stop: ParsedPlanStop): ParsedPlanStop {
  return stop.tipo === 'activity' && stop.ref_id === ACCOMMODATION_ID
    ? { ...stop, tipo: 'accommodation' }
    : stop;
}

interface IndexedDay {
  readonly day: ParsedPlanDay;
  /** Position in the pasted list, for paths; days are used in date order. */
  readonly dayIndex: number;
}

function sortDaysByDate(days: readonly ParsedPlanDay[]): IndexedDay[] {
  return days
    .map((day, dayIndex) => ({
      day: { ...day, paradas: day.paradas.map(correctStopKind) },
      dayIndex,
    }))
    .sort((first, second) => first.day.fecha.localeCompare(second.day.fecha));
}

/** Day number of a date: its position in the trip, or after the last day if it is outside it. */
function getDayNumber(tripDates: readonly IsoDate[], date: IsoDate, fallbackIndex: number): number {
  const index = tripDates.indexOf(date);
  return index === -1 ? fallbackIndex + 1 : index + 1;
}

function buildItinerary(params: {
  readonly input: DerivationInput;
  readonly travelMode: TravelMode;
  readonly terrain: Terrain;
  readonly departure: DepartureDeadline;
  readonly sortedDays: readonly IndexedDay[];
  readonly coordinatesById: ReadonlyMap<string, Coordinates>;
  readonly isBaseApproximate: boolean;
  readonly openingHoursById: ReadonlyMap<string, OpeningHoursByDate>;
  readonly sunsetVisits: SunsetVisits;
  readonly unbookedPlaceIds: ReadonlySet<string>;
}): Result<{ stops: ItineraryStop[]; paths: JsonPath[] }, DayStartTimeMissing[]> {
  const { request, keepsWrittenTimes = false } = params.input;
  const tripDates = listIsoDatesBetween(request.fecha_inicio, request.fecha_fin);
  const stops: ItineraryStop[] = [];
  const paths: JsonPath[] = [];
  const failures: DayStartTimeMissing[] = [];
  params.sortedDays.forEach(({ day, dayIndex }, sortedIndex) => {
    const dayStops = buildDayStops({
      travelMode: params.travelMode,
      day,
      dayIndex,
      dayNumber: getDayNumber(tripDates, day.fecha, sortedIndex),
      request,
      keepsWrittenTimes,
      terrain: params.terrain,
      departure: params.departure,
      coordinatesById: params.coordinatesById,
      isBaseApproximate: params.isBaseApproximate,
      openingHoursById: params.openingHoursById,
      sunsetVisits: params.sunsetVisits,
      unbookedPlaceIds: params.unbookedPlaceIds,
    });
    if (!dayStops.ok) {
      failures.push(dayStops.error);
      return;
    }
    stops.push(...dayStops.value);
    paths.push(...day.paradas.map((_, stopIndex) => ['dias', dayIndex, 'paradas', stopIndex]));
  });
  return failures.length > 0 ? fail(failures) : succeed({ stops: endTripTransfers(stops), paths });
}

/** Nothing comes after the last stop of the trip, whatever transfer the AI wrote for it. */
function endTripTransfers(stops: readonly ItineraryStop[]): ItineraryStop[] {
  return stops.map((stop, index) =>
    index === stops.length - 1
      ? {
          ...stop,
          transferToNext: {
            mode: 'none',
            minutes: 0,
            distanceMeters: 0,
            costPerPerson: 0,
            detail: undefined,
            isEstimated: false,
          },
        }
      : stop,
  );
}

function listPaths(key: string, count: number): JsonPath[] {
  return Array.from({ length: count }, (_, index) => [key, index]);
}

const APPROXIMATE_BASE_MESSAGES: Readonly<Record<Exclude<TripBase, 'none'>, string>> = {
  accommodation: es.tripNotices.accommodationApproximate,
  startingPoint: es.tripNotices.startingPointApproximate,
  parking: es.tripNotices.parkingApproximate,
};

/**
 * Said when the trip's base is only the middle of the places; a day trip by
 * plane has none, so nothing is said.
 */
function buildApproximateLocationNotices(
  overview: TripOverview,
  accommodation: AccommodationLocation,
): TripNotice[] {
  const base = getTripBase(overview);
  if (!accommodation.isApproximate || base === 'none') {
    return [];
  }
  return [
    { kind: 'unverified', message: APPROXIMATE_BASE_MESSAGES[base], refId: ACCOMMODATION_ID },
  ];
}

function buildListedEntities(plan: ParsedPlan, approximateLocationNotices: readonly TripNotice[]) {
  return {
    transportOptions: plan.transporte.map((option) => ({
      id: option.id,
      kind: option.tipo,
      name: option.nombre,
      whereToGet: option.donde_conseguirlo,
      description: option.descripcion,
      price: option.precio,
      schedule: option.horario,
      isRecommended: option.recomendado,
      url: option.url,
      sourceUrl: option.fuente,
    })),
    practicalInfo: plan.info_practica.map((info) => ({
      category: info.categoria,
      fact: info.dato,
      sourceUrl: info.fuente,
    })),
    notices: [
      ...plan.avisos.map((notice) => ({
        kind: notice.tipo,
        message: notice.mensaje,
        refId: notice.ref_id,
      })),
      ...approximateLocationNotices,
    ],
  };
}

function buildRowPaths(params: {
  readonly trip: Trip;
  readonly sortedDays: readonly IndexedDay[];
  readonly stopPaths: readonly JsonPath[];
  readonly guidePaths: readonly JsonPath[];
}): RowPathIndex {
  const { trip } = params;
  return new Map<SectionName, readonly JsonPath[]>([
    ['viaje', [['viaje']]],
    ['dias', params.sortedDays.map(({ dayIndex }) => ['dias', dayIndex])],
    ['lugares', listPaths('lugares', trip.places.length)],
    ['restaurantes', listPaths('restaurantes', trip.restaurants.length)],
    ['itinerario', params.stopPaths],
    ['transporte', listPaths('transporte', trip.transportOptions.length)],
    ['info_practica', listPaths('info_practica', trip.practicalInfo.length)],
    ['avisos', listPaths('avisos', trip.notices.length)],
    ['guia', params.guidePaths],
  ]);
}

function listUnbookedPlaceIds(places: readonly Place[]): ReadonlySet<string> {
  return new Set(
    places
      .filter((place) => place.requiresReservation === false && place.category !== 'event')
      .map((place) => place.id),
  );
}

function buildSunsetVisits(places: readonly Place[], days: readonly TripDay[]): SunsetVisits {
  return {
    placeIds: new Set(
      places.filter((place) => place.bestTime === 'sunset').map((place) => place.id),
    ),
    sunsetByDate: new Map(
      days.flatMap((day) => (day.sunset === undefined ? [] : [[day.date, day.sunset] as const])),
    ),
  };
}

/**
 * Builds the domain trip from the form and the AI's plan, working out every
 * field the AI no longer writes: the trip's `meta`, the form's data, weekday,
 * sunrise and sunset, map links, verification date, day numbers, stop order,
 * start and end times and transfer distances. Also returns, for each row of
 * the trip, where it came from in the JSON, so issues can point at it.
 */
export function deriveTrip(input: DerivationInput): Result<DerivedTrip, DayStartTimeMissing[]> {
  const { request, plan } = input;
  const accommodation = locateAccommodation(input);
  const overview = buildOverview(input, accommodation);
  const places = plan.lugares.map((place) => buildPlace(place, request.creada_en));
  const restaurants = plan.restaurantes.map((restaurant) =>
    buildRestaurant(restaurant, request.creada_en),
  );
  const sortedDays = sortDaysByDate(plan.dias);
  const days = sortedDays.map(({ day }) => buildTripDay(day, overview));
  const itinerary = buildItinerary({
    input,
    travelMode: overview.travel.mode,
    terrain: overview.terrain,
    departure: {
      dateTime: overview.travel.departure.dateTime,
      bufferMinutes: getDepartureBufferMinutes(overview.travel),
    },
    sortedDays,
    coordinatesById: buildCoordinatesIndex({ plan, accommodation, places, restaurants }),
    isBaseApproximate: accommodation.isApproximate,
    openingHoursById: buildOpeningHoursIndex({ places, restaurants }),
    sunsetVisits: buildSunsetVisits(places, days),
    unbookedPlaceIds: listUnbookedPlaceIds(places),
  });
  if (!itinerary.ok) {
    return itinerary;
  }
  const guideRows = buildGuideRows(input.guide ?? []);
  const trip: Trip = {
    meta: {
      schemaVersion: V4_SCHEMA_VERSION,
      destination: request.destino,
      startDate: request.fecha_inicio,
      endDate: request.fecha_fin,
      generatedOn: request.creada_en,
    },
    overview,
    days,
    places,
    guideSections: guideRows.sections,
    restaurants,
    itinerary: itinerary.value.stops,
    ...buildListedEntities(plan, buildApproximateLocationNotices(overview, accommodation)),
  };
  const rowPaths = buildRowPaths({
    trip,
    sortedDays,
    stopPaths: itinerary.value.paths,
    guidePaths: guideRows.paths,
  });
  return succeed({ trip, rowPaths });
}
