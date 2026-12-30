import { useState } from 'react';
import { canEditTrip, getTodayDuringTrip } from '../../../domain/trip';
import { findBookingClosure, findBookingTimeDeficit } from '../../itinerary';
import { useCurrentTrip, useSetBooking } from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { EmptyState, ScreenHeader } from '../../../shared/ui';
import { buildReservationsView } from '../model/reservationsView';
import { BookedReservationItem } from './BookedReservationItem';
import type { TypedBooking } from './BookingEditor';
import { PendingReservationItem } from './PendingReservationItem';
import { useBookingDraft } from './useBookingDraft';
import styles from './reservations.module.css';

/** What to book: pending ones to tick off, and the ones done, with their time and note. */
export function ReservationsScreen() {
  // Measured against the plan: the adjusted day already moves the booked stops.
  const currentTrip = useCurrentTrip();
  const { tripId, plannedTrip: trip, bookings, storage } = currentTrip;
  const setBooking = useSetBooking();
  const now = useNow();
  // Marked in this visit and not finished yet: they stay where they are among the pending.
  const bookingDraft = useBookingDraft(tripId, bookings);
  const { draft } = bookingDraft;
  const [justBookedIds, setJustBookedIds] = useState<readonly string[]>(
    draft?.section === 'pending' ? [draft.reservationId] : [],
  );
  const [editingId, setEditingId] = useState<string | undefined>(
    draft?.section === 'booked' ? draft.reservationId : undefined,
  );
  const canChange = canEditTrip(storage);
  const view = buildReservationsView({
    trip,
    tripId,
    bookings,
    today: getTodayDuringTrip(trip, now),
    justBookedIds,
  });

  // While the one just marked is being finished above, «none booked yet» would contradict it.
  const hasBookedSection =
    view.booked.length > 0 || !view.pending.some((item) => item.isJustBooked);

  function buildPreviewLink(reservationId: string, booking: TypedBooking) {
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

  function findClosure(reservationId: string, time: string) {
    return findBookingClosure({ plannedTrip: trip, decisions: currentTrip, reservationId, time });
  }

  function release(reservationId: string) {
    setJustBookedIds((ids) => ids.filter((id) => id !== reservationId));
    bookingDraft.discardDraft();
  }

  function markBooked(reservationId: string) {
    setBooking.mutate({ tripId, reservationId, booking: { time: undefined, note: undefined } });
    setJustBookedIds((ids) => [...ids, reservationId]);
  }

  function changeEditing(reservationId: string | undefined) {
    setEditingId(reservationId);
    bookingDraft.discardDraft();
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
                    tripId={tripId}
                    canChange={canChange}
                    onMarkBooked={markBooked}
                    onFinish={(reservationId, booking) => {
                      setBooking.mutate({ tripId, reservationId, booking });
                      release(reservationId);
                    }}
                    findClosure={findClosure}
                    findTimeDeficit={findTimeDeficit}
                    buildPreviewLink={buildPreviewLink}
                    onPreview={(reservationId, typed) => {
                      void bookingDraft.openPreview({ reservationId, section: 'pending', typed });
                    }}
                    draftBooking={bookingDraft.findDraftBooking(item.reservationId)}
                    onUndo={(reservationId) => {
                      setBooking.mutate({ tripId, reservationId, booking: undefined });
                      release(reservationId);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
          {hasBookedSection && (
            <section aria-labelledby="booked-title" className={styles.section}>
              <h2 id="booked-title" className={styles.sectionTitle}>
                {es.reservations.bookedTitle}
              </h2>
              {storage.kind === 'cloud' && canChange && view.booked.length > 0 && (
                <p className={styles.hint}>{es.reservations.tickets.sharedNote}</p>
              )}
              {view.booked.length === 0 ? (
                <p className={styles.hint}>{es.reservations.nothingBooked}</p>
              ) : (
                <ul className={styles.list} aria-labelledby="booked-title">
                  {view.booked.map((item) => (
                    <BookedReservationItem
                      key={item.reservationId}
                      item={item}
                      tripId={tripId}
                      isEditing={editingId === item.reservationId}
                      canChange={canChange}
                      onEdit={changeEditing}
                      onCloseEditor={() => {
                        changeEditing(undefined);
                      }}
                      onSave={(reservationId, booking) => {
                        setBooking.mutate({ tripId, reservationId, booking });
                        changeEditing(undefined);
                      }}
                      findClosure={findClosure}
                      findTimeDeficit={findTimeDeficit}
                      buildPreviewLink={buildPreviewLink}
                      onPreview={(reservationId, typed) => {
                        void bookingDraft.openPreview({ reservationId, section: 'booked', typed });
                      }}
                      draftBooking={bookingDraft.findDraftBooking(item.reservationId)}
                      onUnbook={(reservationId) => {
                        setBooking.mutate({ tripId, reservationId, booking: undefined });
                      }}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
