import type { Booking } from '../../../domain/trip';
import type { BookingTimeDeficit } from '../../itinerary';
import { es } from '../../../shared/i18n';
import { Button, ButtonLink, Icon } from '../../../shared/ui';
import type { PendingReservationView } from '../model/reservationsView';
import { BookingEditor, type TypedBooking } from './BookingEditor';
import { ReservationDetails } from './ReservationDetails';
import { ReservationTickets } from './ReservationTickets';
import styles from './reservations.module.css';

interface PendingReservationItemProps {
  readonly item: PendingReservationView;
  readonly tripId: string;
  /** `false` for someone who can only look at the trip. */
  readonly canChange: boolean;
  readonly onMarkBooked: (reservationId: string) => void;
  /** Saves the optional time and note and lets the card move to Hechas. */
  readonly onFinish: (reservationId: string, booking: Booking) => void;
  readonly onUndo: (reservationId: string) => void;
  /** Whether a time typed in the card makes the day miss a fixed time. */
  readonly findTimeDeficit: (reservationId: string, time: string) => BookingTimeDeficit | undefined;
  /** The warning that the place is closed at that time. */
  readonly findClosure: (reservationId: string, time: string) => string | undefined;
  /** «Ver cómo queda el día» for a time and note typed in the card. */
  readonly buildPreviewLink: (reservationId: string, booking: TypedBooking) => string;
  readonly onPreview: (reservationId: string, booking: TypedBooking) => void;
  /** What was typed and not saved before «Ver cómo queda el día». */
  readonly draftBooking: Booking | undefined;
}

/**
 * A reservation to make. Marking it saves it at once but keeps the card where
 * it is, turned into "Reservado" with an optional time and note, until "Listo".
 */
export function PendingReservationItem(props: PendingReservationItemProps) {
  const { item, canChange } = props;
  if (item.isJustBooked) {
    return (
      <li className={`${styles.item ?? ''} ${styles.justBooked ?? ''}`}>
        <p className={styles.doneLabel}>
          <Icon name="check" />
          {es.reservations.booked}
        </p>
        <ReservationDetails item={item} />
        <ReservationTickets
          tripId={props.tripId}
          reservationId={item.reservationId}
          title={item.title}
          isBooked
          canChange={canChange}
        />
        <BookingEditor
          title={item.title}
          booking={props.draftBooking ?? { time: item.time, note: item.note }}
          finishLabel={es.reservations.done}
          secondaryLabel={es.reservations.undo}
          plannedTime={item.plannedTime}
          suggestedSlot={item.suggestedSlot}
          findClosure={(time) => props.findClosure(item.reservationId, time)}
          findTimeDeficit={(time) => props.findTimeDeficit(item.reservationId, time)}
          buildPreviewLink={(booking) => props.buildPreviewLink(item.reservationId, booking)}
          onPreview={(booking) => {
            props.onPreview(item.reservationId, booking);
          }}
          onFinish={(booking) => {
            props.onFinish(item.reservationId, booking);
          }}
          onSecondary={() => {
            props.onUndo(item.reservationId);
          }}
        />
      </li>
    );
  }
  return (
    <li className={styles.item}>
      <ReservationDetails item={item} />
      <ReservationTickets
        tripId={props.tripId}
        reservationId={item.reservationId}
        title={item.title}
        isBooked={false}
        canChange={canChange}
      />
      <div className={styles.actions}>
        {canChange && (
          <Button
            iconName="check"
            aria-label={es.reservations.markBookedLabel(item.title)}
            onClick={() => {
              props.onMarkBooked(item.reservationId);
            }}
          >
            {es.reservations.markBooked}
          </Button>
        )}
        {item.bookingUrl !== undefined && (
          <ButtonLink href={item.bookingUrl} variant="secondary" iconName="external">
            {es.reservations.book}
          </ButtonLink>
        )}
      </div>
    </li>
  );
}
