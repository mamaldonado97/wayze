import { z } from 'zod';
import type { Booking, Bookings } from '../../../domain/trip';

/** Where the card being edited is: a pending one just marked, or one already done. */
export type BookingDraftSection = 'pending' | 'booked';

/**
 * A time and note typed but not saved, kept in the history entry of Reservas
 * while «Ver cómo queda el día» is open, so that going back finds the card as it was.
 */
export interface BookingDraft {
  readonly reservationId: string;
  readonly section: BookingDraftSection;
  readonly typed: Booking;
}

const bookingSchema = z.object({ time: z.string().optional(), note: z.string().optional() });

const draftStateSchema = z.object({
  bookingDraft: z.object({
    reservationId: z.string(),
    section: z.enum(['pending', 'booked']),
    typed: bookingSchema,
    /** What was saved when it was typed. */
    saved: bookingSchema,
  }),
});

export function buildBookingDraftState(draft: BookingDraft, bookings: Bookings): unknown {
  return { bookingDraft: { ...draft, saved: bookings[draft.reservationId] ?? {} } };
}

/**
 * The draft kept in a history entry; `undefined` without one, or when the
 * booking has changed since: it was saved, or undone, so there is nothing left to finish.
 */
export function readBookingDraft(state: unknown, bookings: Bookings): BookingDraft | undefined {
  const parsed = draftStateSchema.safeParse(state);
  if (!parsed.success) {
    return undefined;
  }
  const { reservationId, section, typed, saved } = parsed.data.bookingDraft;
  const current = bookings[reservationId];
  const isUnchanged =
    current !== undefined && current.time === saved.time && current.note === saved.note;
  return isUnchanged
    ? { reservationId, section, typed: { time: typed.time, note: typed.note } }
    : undefined;
}
