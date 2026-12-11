import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { Booking, Bookings } from '../../../domain/trip';
import { routes } from '../../../shared/lib';
import {
  buildBookingDraftState,
  readBookingDraft,
  type BookingDraftSection,
} from '../model/bookingDraft';

interface BookingPreviewRequest {
  readonly reservationId: string;
  readonly section: BookingDraftSection;
  readonly typed: { readonly time: string; readonly note?: string };
}

/** What was typed in a card before «Ver cómo queda el día», found again on the way back. */
export function useBookingDraft(tripId: string, bookings: Bookings) {
  const location = useLocation();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => readBookingDraft(location.state, bookings));

  return {
    draft,
    discardDraft: () => {
      setDraft(undefined);
    },
    findDraftBooking: (reservationId: string): Booking | undefined =>
      draft?.reservationId === reservationId ? draft.typed : undefined,
    openPreview: async ({ reservationId, section, typed }: BookingPreviewRequest) => {
      const booking = { time: typed.time, note: typed.note };
      // Kept in this history entry, so that any way back (also the phone's) brings it along.
      await navigate(location.pathname, {
        replace: true,
        preventScrollReset: true,
        state: buildBookingDraftState({ reservationId, section, typed: booking }, bookings),
      });
      await navigate(routes.bookingPreview(tripId, { reservationId, ...typed }));
    },
  };
}
