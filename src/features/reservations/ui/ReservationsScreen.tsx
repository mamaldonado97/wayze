import { useState } from 'react';
import { canEditTrip, getTodayDuringTrip } from '../../../domain/trip';
import { findBookingTimeDeficit } from '../../itinerary';
import { useCurrentTrip, useSetBooking } from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { EmptyState, ScreenHeader } from '../../../shared/ui';
import { buildReservationsView } from '../model/reservationsView';
import { BookedReservationItem } from './BookedReservationItem';
import { PendingReservationItem } from './PendingReservationItem';
import styles from './reservations.module.css';

/** What to book: pending ones to tick off, and the ones done, with their time and note. */
export function ReservationsScreen() {
  // Measured against the plan: the adjusted day already moves the booked stops.
  const currentTrip = useCurrentTrip();
  const { tripId, plannedTrip: trip, bookings, storage } = currentTrip;
  const setBooking = useSetBooking();
  const now = useNow();
  // Marked in this visit and not finished yet: they stay where they are among the pending.
  const [justBookedIds, setJustBookedIds] = useState<readonly string[]>([]);
  const [editingId, setEditingId] = useState<string | undefined>();
  const canChange = canEditTrip(storage);
  const view = buildReservationsView({
    trip,
    tripId,
    bookings,
    today: getTodayDuringTrip(trip, now),
    justBookedIds,
  });

  function buildPreviewLink(
    reservationId: string,
    booking: { readonly time: string; readonly note?: string },
  ) {
    return routes.bookingPreview(tripId, { reservationId, ...booking });
  }

  function findTimeDeficit(reservationId: string, time: string) {
    return findBookingTimeDeficit({
      plannedTrip: trip,
      tripId,
      decisions: currentTrip,
      reservationId,
      time,
    });
  }

  function release(reservationId: string) {
    setJustBookedIds((ids) => ids.filter((id) => id !== reservationId));
  }

  function markBooked(reservationId: string) {
    setBooking.mutate({ tripId, reservationId, booking: { time: undefined, note: undefined } });
    setJustBookedIds((ids) => [...ids, reservationId]);
  }

  return (
    <div className={styles.screen}>
      <ScreenHeader
        title={es.reservations.title}
        subtitle={trip.overview.destination}
        backTo={routes.home()}
      />
      {view.pending.length === 0 && view.booked.length === 0 ? (
        <EmptyState iconName="ticket" message={es.reservations.noReservations} />
      ) : (
        <>
          {!canChange && <p className={styles.hint}>{es.reservations.readOnly}</p>}
          <section aria-labelledby="pending-title" className={styles.section}>
            <h2 id="pending-title" className={styles.sectionTitle}>
              {es.reservations.pendingTitle}
            </h2>
            {view.pending.length === 0 ? (
              <p className={styles.hint}>{es.reservations.nothingPending}</p>
            ) : (
              <ul className={styles.list} aria-labelledby="pending-title">
                {view.pending.map((item) => (
                  <PendingReservationItem
                    key={item.reservationId}
                    item={item}
                    canChange={canChange}
                    onMarkBooked={markBooked}
                    onFinish={(reservationId, booking) => {
                      setBooking.mutate({ tripId, reservationId, booking });
                      release(reservationId);
                    }}
                    findTimeDeficit={findTimeDeficit}
                    buildPreviewLink={buildPreviewLink}
                    onUndo={(reservationId) => {
                      setBooking.mutate({ tripId, reservationId, booking: undefined });
                      release(reservationId);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="booked-title" className={styles.section}>
            <h2 id="booked-title" className={styles.sectionTitle}>
              {es.reservations.bookedTitle}
            </h2>
            {view.booked.length === 0 ? (
              <p className={styles.hint}>{es.reservations.nothingBooked}</p>
            ) : (
              <ul className={styles.list} aria-labelledby="booked-title">
                {view.booked.map((item) => (
                  <BookedReservationItem
                    key={item.reservationId}
                    item={item}
                    isEditing={editingId === item.reservationId}
                    canChange={canChange}
                    onEdit={setEditingId}
                    onCloseEditor={() => {
                      setEditingId(undefined);
                    }}
                    onSave={(reservationId, booking) => {
                      setBooking.mutate({ tripId, reservationId, booking });
                      setEditingId(undefined);
                    }}
                    findTimeDeficit={findTimeDeficit}
                    buildPreviewLink={buildPreviewLink}
                    onUnbook={(reservationId) => {
                      setBooking.mutate({ tripId, reservationId, booking: undefined });
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
