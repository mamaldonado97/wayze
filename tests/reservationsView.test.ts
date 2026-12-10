import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import type { Booking, Trip } from '../src/domain/trip';
import {
  buildReservationsView,
  describeBookingTimeChange,
} from '../src/features/reservations/model/reservationsView';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const lisbon = loadLisbonTrip();
const NOTHING: Booking = { time: undefined, note: undefined };

// Three things to book: Friday night's arrival has none, so Saturday's castle, Sunday's
// Jerónimos and a general notice without a day.
const trip: Trip = {
  ...lisbon,
  places: lisbon.places.map((place) =>
    place.id === 'L03' ? { ...place, requiresReservation: true } : place,
  ),
  notices: [
    ...lisbon.notices,
    { kind: 'reserve', message: 'Reserva el traslado al aeropuerto', refId: undefined },
  ],
};

function buildView(
  bookings: Record<string, Booking>,
  options: { today?: string; justBookedIds?: string[] } = {},
) {
  return buildReservationsView({
    trip,
    tripId: 'trip-1',
    bookings,
    today: options.today as IsoDate | undefined,
    justBookedIds: options.justBookedIds ?? [],
  });
}

describe('buildReservationsView', () => {
  it('lists pending ones by day, with when, price and what the AI advised', () => {
    const view = buildView({});
    expect(view.pendingCount).toBe(3);
    expect(view.pending.map((item) => item.title)).toEqual([
      'Castelo de São Jorge',
      'Mosteiro dos Jerónimos',
      'Reserva el traslado al aeropuerto',
    ]);
    expect(view.pending[1]).toMatchObject({
      when: 'dom, 13 dic · 14:00',
      price: expect.stringMatching(/^18\s€ por persona$/) as unknown,
      placeLink: '/viaje/trip-1/lugar/L11',
      advice: expect.stringContaining('claustro') as unknown,
    });
    expect(view.pending[2]).toMatchObject({
      when: undefined,
      price: undefined,
      placeLink: undefined,
    });
  });

  it('moves booked ones to their own list, saying when they are booked for, without the advice', () => {
    const view = buildView({ L11: { time: '13:45', note: 'Código 1234' }, L03: NOTHING });
    expect(view.pendingCount).toBe(1);
    expect(
      view.booked.map(({ title, status, when, advice, note }) => ({
        title,
        status,
        when,
        advice,
        note,
      })),
    ).toEqual([
      {
        title: 'Castelo de São Jorge',
        status: 'Reservado',
        when: 'sáb, 12 dic · 10:40',
        advice: undefined,
        note: undefined,
      },
      {
        title: 'Mosteiro dos Jerónimos',
        status: 'Reservado',
        when: 'dom, 13 dic · 13:45',
        advice: undefined,
        note: 'Código 1234',
      },
    ]);
  });

  it('keeps the booked time on the badge of a reservation without a day', () => {
    const notice = buildView({}).pending[2];
    const view = buildView({ [notice?.reservationId ?? '']: { time: '10:00', note: undefined } });
    expect(view.booked.at(-1)).toMatchObject({ status: 'Reservado · 10:00', when: undefined });
  });

  it('puts today’s first while travelling', () => {
    const view = buildView({ L11: NOTHING, L03: NOTHING }, { today: '2026-12-13' });
    expect(view.booked.map(({ title, isToday }) => ({ title, isToday }))).toEqual([
      { title: 'Mosteiro dos Jerónimos', isToday: true },
      { title: 'Castelo de São Jorge', isToday: false },
    ]);
  });

  it('keeps one just marked in its place among the pending, without counting it', () => {
    const view = buildView({ L11: { time: '13:45', note: undefined } }, { justBookedIds: ['L11'] });
    expect(view.pendingCount).toBe(2);
    expect(
      view.pending.map(({ title, isJustBooked, time }) => ({ title, isJustBooked, time })),
    ).toEqual([
      { title: 'Castelo de São Jorge', isJustBooked: false, time: undefined },
      { title: 'Mosteiro dos Jerónimos', isJustBooked: true, time: '13:45' },
      { title: 'Reserva el traslado al aeropuerto', isJustBooked: false, time: undefined },
    ]);
    expect(view.booked).toEqual([]);
    // Undone elsewhere meanwhile: it is just pending again.
    expect(buildView({}, { justBookedIds: ['L11'] }).pending[1]?.isJustBooked).toBe(false);
  });
});

describe('describeBookingTimeChange', () => {
  it('says how much later or earlier than planned the booking is', () => {
    expect(describeBookingTimeChange({ plannedTime: '14:00', typedTime: '15:30' })).toEqual({
      summary: '1 h 30 min más tarde de lo planificado.',
      detail:
        'Estaba planificada a las 14:00. La parada quedará fija a la hora de la reserva y el resto del día se recolocará a su alrededor.',
    });
    expect(describeBookingTimeChange({ plannedTime: '14:00', typedTime: '13:45' })?.summary).toBe(
      '15 min antes de lo planificado.',
    );
  });

  it('says nothing for the planned time, an unplanned one or a half-typed one', () => {
    expect(describeBookingTimeChange({ plannedTime: '14:00', typedTime: '14:00' })).toBeUndefined();
    expect(
      describeBookingTimeChange({ plannedTime: undefined, typedTime: '15:00' }),
    ).toBeUndefined();
    expect(describeBookingTimeChange({ plannedTime: '14:00', typedTime: '' })).toBeUndefined();
  });
});
