import { z } from 'zod';
import {
  countDaysBetween,
  listIsoDatesBetween,
  parseIsoDate,
  parseTimeOfDay,
  type IsoDate,
  type LocalDateTime,
} from '../../../domain/schedule';
import { isSchengenCountry } from '../../../domain/places';
import {
  isDayTrip,
  type Coordinates,
  type LuggageKind,
  type PlannedTravel,
  type TravelMode,
  type TripPace,
  type TripRequest,
} from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { fail, succeed, type Result } from '../../../shared/lib';

/**
 * One answer per day is what fits in a single AI reply; a longer trip is
 * better planned in parts.
 */
export const MAXIMUM_PLANNED_DAYS = 14;
export const MAXIMUM_TRAVELERS = 20;
export const MINIMUM_TRAVELERS = 1;

const coordinatesSchema = z.object({ latitude: z.number(), longitude: z.number() });

/** The form exactly as typed, so a half-filled form can be kept as a draft. */
export const tripFormValuesSchema = z.object({
  destination: z.string().catch(''),
  startDate: z.string().catch(''),
  endDate: z.string().catch(''),
  travelerCount: z.string().catch('2'),
  luggage: z.enum(['carryOnOnly', 'checkedBag']).catch('carryOnOnly'),
  pace: z.enum(['relaxed', 'normal', 'active']).catch('normal'),
  // Drafts saved before travelling by car existed were all by plane.
  travelMode: z.enum(['flight', 'car']).catch('flight'),
  arrivalDate: z.string().catch(''),
  arrivalTime: z.string().catch(''),
  arrivalAirport: z.string().catch(''),
  /** The country of the airport picked from the suggestions; `null` once it is typed by hand. */
  arrivalCountryCode: z.string().nullable().catch(null),
  departureDate: z.string().catch(''),
  departureTime: z.string().catch(''),
  departureAirport: z.string().catch(''),
  departureCountryCode: z.string().nullable().catch(null),
  /** As the traveller said; `null` while it follows the departure airport. */
  hasPassportControl: z.boolean().nullable().catch(null),
  accommodationAddress: z.string().catch(''),
  /** Where the address picked from the suggestions is; `null` once it is typed by hand. */
  accommodationCoordinates: coordinatesSchema.nullable().catch(null),
  startingPoint: z.string().catch(''),
  startingPointCoordinates: coordinatesSchema.nullable().catch(null),
  restDates: z.array(z.string()).catch([]),
  mustSee: z.string().catch(''),
  avoid: z.string().catch(''),
  interests: z.string().catch(''),
  includesDayTrips: z.boolean().catch(false),
  diet: z.string().catch(''),
  ticketPolicy: z.string().catch(''),
});

export type TripFormValues = z.infer<typeof tripFormValuesSchema>;
export type TripFormField = keyof TripFormValues;
export type TripFormErrors = Partial<Record<TripFormField, string>>;

const errors = es.planner.errors;

export function createEmptyTripForm(): TripFormValues {
  return {
    ...tripFormValuesSchema.parse({}),
    luggage: 'carryOnOnly' satisfies LuggageKind,
    pace: 'normal' satisfies TripPace,
    travelMode: 'flight' satisfies TravelMode,
    ticketPolicy: es.planner.defaults.ticketPolicy,
  };
}

/**
 * An address or airport typed by hand is no longer the suggestion that was
 * picked, so its coordinates or country are dropped unless the change brings
 * new ones.
 */
function dropStaleSuggestions(changes: Partial<TripFormValues>): Partial<TripFormValues> {
  return {
    ...(changes.accommodationAddress === undefined ? {} : { accommodationCoordinates: null }),
    ...(changes.startingPoint === undefined ? {} : { startingPointCoordinates: null }),
    ...(changes.arrivalAirport === undefined ? {} : { arrivalCountryCode: null }),
    ...(changes.departureAirport === undefined ? {} : { departureCountryCode: null }),
    ...changes,
  };
}

/**
 * The value of a field that copies another one (`leader`) while it is empty
 * or still equal to it, so it only needs typing when it differs.
 */
function followLeader(params: {
  readonly follower: string;
  readonly previousLeader: string;
  readonly newLeader: string | undefined;
}): string {
  const { follower, previousLeader, newLeader } = params;
  const isFollowing = follower === '' || follower === previousLeader;
  return newLeader !== undefined && isFollowing ? newLeader : follower;
}

/**
 * Applies a change to the form. The arrival and departure dates follow the
 * trip's first and last day, and the departure airport follows the arrival
 * one, while they are empty or still equal to them: they only need typing
 * when they differ.
 */
export function applyTripFormChanges(
  values: TripFormValues,
  changes: Partial<TripFormValues>,
): TripFormValues {
  const updated = { ...values, ...dropStaleSuggestions(changes) };
  const departureAirport = followLeader({
    follower: updated.departureAirport,
    previousLeader: values.arrivalAirport,
    newLeader: changes.arrivalAirport,
  });
  const hasDepartureAirportChanged = departureAirport !== values.departureAirport;
  return {
    ...updated,
    arrivalDate: followLeader({
      follower: updated.arrivalDate,
      previousLeader: values.startDate,
      newLeader: changes.startDate,
    }),
    departureDate: followLeader({
      follower: updated.departureDate,
      previousLeader: values.endDate,
      newLeader: changes.endDate,
    }),
    departureAirport,
    departureCountryCode:
      departureAirport === updated.arrivalAirport
        ? (updated.arrivalCountryCode ?? updated.departureCountryCode)
        : updated.departureCountryCode,
    // What was said of one airport does not hold for another.
    hasPassportControl: hasDepartureAirportChanged ? null : updated.hasPassportControl,
  };
}

/**
 * The errors still worth showing after a change: those of the fields whose
 * value changed are dropped, until the form is checked again.
 */
export function dropChangedFieldErrors(params: {
  readonly errors: TripFormErrors;
  readonly previousValues: TripFormValues;
  readonly values: TripFormValues;
}): TripFormErrors {
  const { errors: formErrors, previousValues, values } = params;
  return Object.fromEntries(
    Object.entries(formErrors).filter(([field]) => {
      const formField = field as TripFormField;
      return previousValues[formField] === values[formField];
    }),
  );
}

/** Restores a saved draft, filling in whatever is missing or no longer valid. */
export function readTripFormValues(saved: unknown): TripFormValues {
  const parsed = tripFormValuesSchema.safeParse(saved);
  return parsed.success ? parsed.data : createEmptyTripForm();
}

function optionalText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

function readDate(text: string): IsoDate | undefined {
  const result = parseIsoDate(text);
  return result.ok ? result.value : undefined;
}

function readDateTime(dateText: string, timeText: string): LocalDateTime | undefined {
  const date = readDate(dateText);
  const time = parseTimeOfDay(timeText);
  return date !== undefined && time.ok ? { date, minutesOfDay: time.value } : undefined;
}

function isLater(later: LocalDateTime, earlier: LocalDateTime): boolean {
  return (
    later.date > earlier.date ||
    (later.date === earlier.date && later.minutesOfDay > earlier.minutesOfDay)
  );
}

/** The trip dates, when both ends are valid and in order, for the rest-day choice. */
export function listFormTripDates(values: TripFormValues): IsoDate[] {
  const startDate = readDate(values.startDate);
  const endDate = readDate(values.endDate);
  if (startDate === undefined || endDate === undefined) {
    return [];
  }
  const dayCount = countDaysBetween(startDate, endDate) + 1;
  return dayCount > MAXIMUM_PLANNED_DAYS ? [] : listIsoDatesBetween(startDate, endDate);
}

/**
 * Whether the form is for a day trip, which needs no accommodation. Only
 * once both dates are valid: until then the accommodation is still asked for.
 */
export function isFormDayTrip(values: TripFormValues): boolean {
  const startDate = readDate(values.startDate);
  const endDate = readDate(values.endDate);
  return startDate !== undefined && endDate !== undefined && isDayTrip({ startDate, endDate });
}

/**
 * Whether the flight back goes through passport control: what the traveller
 * said or, until then, whether the airport picked is outside the Schengen area.
 */
export function expectsPassportControl(values: TripFormValues): boolean {
  const { hasPassportControl, departureCountryCode } = values;
  return (
    hasPassportControl ??
    (departureCountryCode !== null && !isSchengenCountry(departureCountryCode))
  );
}

/** On a day trip by car the traveller may say where they arrive; otherwise the AI picks a car park. */
export function canGiveStartingPoint(values: TripFormValues): boolean {
  return values.travelMode === 'car' && isFormDayTrip(values);
}

/**
 * The traveller count one step up or down from what is typed, kept between one
 * and the maximum. Something unreadable starts again from one.
 */
export function stepTravelerCount(typedCount: string, step: 1 | -1): string {
  const count = Number.parseInt(typedCount, 10);
  const current = Number.isNaN(count) ? MINIMUM_TRAVELERS - step : count;
  const next = Math.min(MAXIMUM_TRAVELERS, Math.max(MINIMUM_TRAVELERS, current + step));
  return String(next);
}

const AIRPORT_FIELDS = ['arrivalAirport', 'departureAirport'] as const;

function checkRequiredTexts(values: TripFormValues, formErrors: TripFormErrors): void {
  const requiredFields = [
    'destination' as const,
    ...(isFormDayTrip(values) ? [] : ['accommodationAddress' as const]),
    ...(values.travelMode === 'flight' ? AIRPORT_FIELDS : []),
  ];
  for (const field of requiredFields) {
    if (values[field].trim() === '') {
      formErrors[field] = errors.required;
    }
  }
  const travelerCount = Number(values.travelerCount);
  if (
    !Number.isInteger(travelerCount) ||
    travelerCount < MINIMUM_TRAVELERS ||
    travelerCount > MAXIMUM_TRAVELERS
  ) {
    formErrors.travelerCount = errors.travelerCount(MAXIMUM_TRAVELERS);
  }
}

function checkTripDates(values: TripFormValues, formErrors: TripFormErrors): void {
  const startDate = readDate(values.startDate);
  const endDate = readDate(values.endDate);
  if (startDate === undefined) {
    formErrors.startDate = errors.date;
  }
  if (endDate === undefined) {
    formErrors.endDate = errors.date;
  }
  if (startDate === undefined || endDate === undefined) {
    return;
  }
  if (endDate < startDate) {
    formErrors.endDate = errors.endBeforeStart;
  } else if (countDaysBetween(startDate, endDate) + 1 > MAXIMUM_PLANNED_DAYS) {
    formErrors.endDate = errors.tooManyDays(MAXIMUM_PLANNED_DAYS);
  }
}

/**
 * Checks the date and the time of the arrival or the departure, each on its
 * own field, so the error points at what is missing.
 */
function checkJourneyEnd(params: {
  readonly values: TripFormValues;
  readonly fields:
    | { readonly date: 'arrivalDate'; readonly time: 'arrivalTime' }
    | { readonly date: 'departureDate'; readonly time: 'departureTime' };
  readonly formErrors: TripFormErrors;
}): LocalDateTime | undefined {
  const { values, fields, formErrors } = params;
  const date = readDate(values[fields.date]);
  const time = parseTimeOfDay(values[fields.time]);
  if (date === undefined) {
    formErrors[fields.date] = errors.date;
  } else if (date < values.startDate || date > values.endDate) {
    formErrors[fields.date] = errors.outsideTrip;
  }
  if (!time.ok) {
    formErrors[fields.time] = errors.time;
  }
  return date !== undefined && time.ok ? { date, minutesOfDay: time.value } : undefined;
}

function checkArrivalAndDeparture(values: TripFormValues, formErrors: TripFormErrors): void {
  const arrival = checkJourneyEnd({
    values,
    fields: { date: 'arrivalDate', time: 'arrivalTime' },
    formErrors,
  });
  const departure = checkJourneyEnd({
    values,
    fields: { date: 'departureDate', time: 'departureTime' },
    formErrors,
  });
  const hasDepartureError =
    formErrors.departureDate !== undefined || formErrors.departureTime !== undefined;
  if (arrival === undefined || departure === undefined || hasDepartureError) {
    return;
  }
  if (!isLater(departure, arrival)) {
    // On the same day it is the time that is wrong; on an earlier day, the date.
    const field = departure.date === arrival.date ? 'departureTime' : 'departureDate';
    formErrors[field] = errors.departureBeforeArrival;
  }
}

/** Arrival and departure, already checked; airports only when flying. */
function toPlannedTravel(values: TripFormValues): PlannedTravel {
  const arrival = {
    dateTime: readDateTime(values.arrivalDate, values.arrivalTime) as LocalDateTime,
  };
  const departure = {
    dateTime: readDateTime(values.departureDate, values.departureTime) as LocalDateTime,
  };
  if (values.travelMode === 'car') {
    return { mode: 'car', arrival, departure };
  }
  return {
    mode: 'flight',
    arrival: { ...arrival, airport: values.arrivalAirport.trim() },
    departure: { ...departure, airport: values.departureAirport.trim() },
  };
}

/** Where the trip's base is, if its address was picked from the suggestions. */
function readBaseCoordinates(values: TripFormValues): Coordinates | undefined {
  if (!isFormDayTrip(values)) {
    return values.accommodationCoordinates ?? undefined;
  }
  const hasStartingPoint = canGiveStartingPoint(values) && values.startingPoint.trim() !== '';
  return hasStartingPoint ? (values.startingPointCoordinates ?? undefined) : undefined;
}

function toTripRequest(values: TripFormValues, today: IsoDate): TripRequest {
  const tripDates = listFormTripDates(values);
  return {
    destination: values.destination.trim(),
    startDate: values.startDate as IsoDate,
    endDate: values.endDate as IsoDate,
    travelerCount: Number(values.travelerCount),
    luggage: values.luggage,
    hasPassportControl: values.travelMode === 'flight' ? expectsPassportControl(values) : undefined,
    travel: toPlannedTravel(values),
    // Whatever was typed before the dates became a single day is left out.
    accommodationAddress: isFormDayTrip(values) ? undefined : values.accommodationAddress.trim(),
    startingPointAddress: canGiveStartingPoint(values)
      ? optionalText(values.startingPoint)
      : undefined,
    baseCoordinates: readBaseCoordinates(values),
    pace: values.pace,
    // Rest days left over from other dates are dropped rather than reported.
    restDates: tripDates.filter((date) => values.restDates.includes(date)),
    mustSee: optionalText(values.mustSee),
    avoid: optionalText(values.avoid),
    interests: optionalText(values.interests),
    includesDayTrips: values.includesDayTrips,
    diet: optionalText(values.diet),
    ticketPolicy: optionalText(values.ticketPolicy),
    createdOn: today,
  };
}

/**
 * Checks the trip form and turns it into the request the prompt is built
 * from. `today` becomes the trip's verification date.
 */
export function validateTripForm(
  values: TripFormValues,
  today: IsoDate,
): Result<TripRequest, TripFormErrors> {
  const formErrors: TripFormErrors = {};
  checkRequiredTexts(values, formErrors);
  checkTripDates(values, formErrors);
  if (formErrors.startDate === undefined && formErrors.endDate === undefined) {
    checkArrivalAndDeparture(values, formErrors);
  }
  return Object.keys(formErrors).length > 0
    ? fail(formErrors)
    : succeed(toTripRequest(values, today));
}
