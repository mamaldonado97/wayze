import { MINUTES_PER_HOUR, type IsoDate, type MinutesOfDay } from '../schedule';
import {
  findPlace,
  findRestaurant,
  getSelectedMealOptionId,
  type MealSelections,
} from './itineraryQueries';
import type { ItineraryStop, Trip } from './trip';

/** Price per person, a single amount when both ends are equal. */
export interface PricePerPerson {
  readonly minimum: number;
  readonly maximum: number;
}

/** Something to book before going: a ticket, a table. */
export interface Reservation {
  /** The place or restaurant id it is about, or the notice text when it names none. */
  readonly reservationId: string;
  readonly title: string;
  /** The AI's advice about it, from a `reservar` notice. */
  readonly advice: string | undefined;
  /** Set when it is about one of the trip's places, to open it. */
  readonly placeId: string | undefined;
  readonly bookingUrl: string | undefined;
  /** When the itinerary goes there: the first stop at that place or restaurant. */
  readonly date: IsoDate | undefined;
  readonly startTime: MinutesOfDay | undefined;
  readonly pricePerPerson: PricePerPerson | undefined;
  /** Minutes between booking slots, from the hour, when the place books by slots. */
  readonly entrySlotMinutes: number | undefined;
}

/** A reservation marked as made, with what the traveller noted about it. */
export interface Booking {
  /** `HH:MM`, the time of the booking (which may differ from the itinerary's). */
  readonly time: string | undefined;
  readonly note: string | undefined;
}

/** Bookings by `reservationId`. A reservation is pending until it has one. */
export type Bookings = Readonly<Record<string, Booking>>;

function findFirstStopAt(trip: Trip, refId: string): ItineraryStop | undefined {
  return trip.itinerary.find(
    (stop) =>
      (stop.kind === 'activity' || stop.kind === 'meal') &&
      (stop.refId === refId || stop.mealOptionIds.includes(refId)),
  );
}

function describeReference(trip: Trip, refId: string | undefined) {
  const place = refId === undefined ? undefined : findPlace(trip, refId);
  if (place !== undefined) {
    return {
      title: place.name,
      placeId: place.id,
      bookingUrl: place.ticketsUrl,
      entrySlotMinutes: place.entrySlotMinutes,
      pricePerPerson:
        place.adultPrice === undefined
          ? undefined
          : { minimum: place.adultPrice, maximum: place.adultPrice },
    };
  }
  const restaurant = refId === undefined ? undefined : findRestaurant(trip, refId);
  if (restaurant === undefined) {
    return undefined;
  }
  const { minimumPricePerPerson, maximumPricePerPerson } = restaurant;
  return {
    title: restaurant.name,
    placeId: undefined,
    bookingUrl: restaurant.reservationUrl,
    entrySlotMinutes: undefined,
    pricePerPerson:
      minimumPricePerPerson === undefined || maximumPricePerPerson === undefined
        ? undefined
        : { minimum: minimumPricePerPerson, maximum: maximumPricePerPerson },
  };
}

function buildReservation(params: {
  readonly trip: Trip;
  readonly reservationId: string;
  readonly advice: string | undefined;
}): Reservation {
  const { trip, reservationId, advice } = params;
  const reference = describeReference(trip, reservationId);
  const stop = reference === undefined ? undefined : findFirstStopAt(trip, reservationId);
  return {
    reservationId,
    title: reference?.title ?? advice ?? reservationId,
    advice: reference === undefined ? undefined : advice,
    placeId: reference?.placeId,
    bookingUrl: reference?.bookingUrl,
    date: stop?.date,
    startTime: stop?.startTime,
    pricePerPerson: reference?.pricePerPerson,
    entrySlotMinutes: reference?.entrySlotMinutes,
  };
}

/** Slots shorter than an hour start again at every hour (xx:00, xx:45); longer ones, at midnight. */
function listSlotsAround(time: MinutesOfDay, slotMinutes: number): MinutesOfDay[] {
  if (slotMinutes >= MINUTES_PER_HOUR) {
    const earlier = Math.floor(time / slotMinutes) * slotMinutes;
    return [earlier, earlier + slotMinutes];
  }
  const hourStart = Math.floor(time / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
  const slotsInHour = Math.ceil(MINUTES_PER_HOUR / slotMinutes);
  return [
    ...Array.from({ length: slotsInHour }, (_, index) => hourStart + index * slotMinutes),
    hourStart + MINUTES_PER_HOUR,
  ];
}

/**
 * The booking slot nearest to the planned time, for a place that books by
 * slots. Between two as near, the later one: nobody goes in before arriving.
 * `undefined` without slots or without a planned time.
 */
export function findNearestEntrySlot(
  reservation: Pick<Reservation, 'startTime' | 'entrySlotMinutes'>,
): MinutesOfDay | undefined {
  const { startTime, entrySlotMinutes } = reservation;
  if (startTime === undefined || entrySlotMinutes === undefined || entrySlotMinutes <= 0) {
    return undefined;
  }
  return listSlotsAround(startTime, entrySlotMinutes).reduce((nearest, slot) =>
    Math.abs(slot - startTime) <= Math.abs(nearest - startTime) ? slot : nearest,
  );
}

/**
 * What to book: `reservar` notices plus the itinerary's places that require a
 * reservation. A place named by a notice is listed once, with its advice.
 */
export function listReservations(trip: Trip): Reservation[] {
  const reservations = new Map<string, Reservation>();
  for (const notice of trip.notices.filter((candidate) => candidate.kind === 'reserve')) {
    const reservationId = notice.refId ?? notice.message;
    reservations.set(
      reservationId,
      buildReservation({ trip, reservationId, advice: notice.message }),
    );
  }
  const visitedPlaceIds = new Set(
    trip.itinerary.filter((stop) => stop.kind === 'activity').map((stop) => stop.refId),
  );
  for (const place of trip.places) {
    const isNeeded = place.requiresReservation === true && visitedPlaceIds.has(place.id);
    if (isNeeded && !reservations.has(place.id)) {
      reservations.set(
        place.id,
        buildReservation({ trip, reservationId: place.id, advice: undefined }),
      );
    }
  }
  return [...reservations.values()];
}

/** Reservations without a booking yet. */
export function countPendingReservations(trip: Trip, bookings: Bookings = {}): number {
  return listReservations(trip).filter((reservation) => !(reservation.reservationId in bookings))
    .length;
}

/**
 * The reservation a stop needs, if any: the visit's place, or the meal's
 * chosen restaurant (only that one: the other options need no booking).
 */
export function findReservationForStop(params: {
  readonly trip: Trip;
  readonly stop: ItineraryStop;
  readonly selections: MealSelections;
}): Reservation | undefined {
  const { trip, stop, selections } = params;
  const refId =
    stop.kind === 'activity'
      ? stop.refId
      : stop.kind === 'meal'
        ? getSelectedMealOptionId(stop, selections)
        : undefined;
  return refId === undefined
    ? undefined
    : listReservations(trip).find((reservation) => reservation.reservationId === refId);
}

/** A booking as storage keeps it: without empty keys, which Firestore does not accept. */
export interface StoredBooking {
  time?: string;
  note?: string;
}

/** A booking without its empty fields. */
export function toStoredBooking(booking: Booking): StoredBooking {
  return {
    ...(booking.time === undefined ? {} : { time: booking.time }),
    ...(booking.note === undefined ? {} : { note: booking.note }),
  };
}

/**
 * The bookings after a change, in the shape storage keeps them: a booking
 * without time or note is `{}`, and `undefined` removes it (pending again).
 */
export function applyBookingChange(
  bookings: Readonly<
    Record<string, { readonly time?: string | undefined; readonly note?: string | undefined }>
  >,
  change: { readonly reservationId: string; readonly booking: Booking | undefined },
): Record<string, StoredBooking> {
  const others = Object.entries(bookings)
    .filter(([reservationId]) => reservationId !== change.reservationId)
    .map(([reservationId, booking]): [string, StoredBooking] => [
      reservationId,
      toStoredBooking({ time: booking.time, note: booking.note }),
    ]);
  const changed: [string, StoredBooking][] =
    change.booking === undefined ? [] : [[change.reservationId, toStoredBooking(change.booking)]];
  return Object.fromEntries([...others, ...changed]);
}

/** Bookings as storage returns them (empty fields left out), with every field present. */
export function readStoredBookings(
  stored: Readonly<
    Record<string, { readonly time?: string | undefined; readonly note?: string | undefined }>
  >,
): Bookings {
  return Object.fromEntries(
    Object.entries(stored).map(([reservationId, booking]) => [
      reservationId,
      { time: booking.time, note: booking.note },
    ]),
  );
}
