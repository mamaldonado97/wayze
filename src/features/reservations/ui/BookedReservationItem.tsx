import type { Booking } from '../../../domain/trip';
import type { BookingTimeDeficit } from '../../itinerary';
import { es } from '../../../shared/i18n';
import { Badge, Button } from '../../../shared/ui';
import type { BookedReservationView } from '../model/reservationsView';
import { BookingEditor, type TypedBooking } from './BookingEditor';
import { ReservationDetails } from './ReservationDetails';
import { ReservationTickets } from './ReservationTickets';
import styles from './reservations.module.css';

interface BookedReservationItemProps {
  readonly item: BookedReservationView;
  readonly isEditing: boolean;
  readonly tripId: string;
  /** `false` for someone who can only look at the trip. */
  readonly canChange: boolean;
  readonly onEdit: (reservationId: string) => void;
  readonly onCloseEditor: () => void;
  readonly onSave: (reservationId: string, booking: Booking) => void;
  readonly onUnbook: (reservationId: string) => void;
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

export function BookedReservationItem(props: BookedReservationItemProps) {
  const { item, isEditing, canChange } = props;
  const hasDetails = item.time !== undefined || item.note !== undefined;
  return (
    <li className={`${styles.item ?? ''} ${item.isToday ? (styles.today ?? '') : ''}`}>
      <div className={styles.status}>
        <Badge tone="done">{item.status}</Badge>
        {item.isToday && <Badge tone="meal">{es.reservations.today}</Badge>}
      </div>
      <ReservationDetails item={item} />
      {item.note !== undefined && <p className={styles.note}>{item.note}</p>}
      <ReservationTickets
        tripId={props.tripId}
        reservationId={item.reservationId}
        title={item.title}
        isBooked
        canChange={canChange}
      />
      {isEditing && canChange ? (
        <BookingEditor
          title={item.title}
          booking={props.draftBooking ?? { time: item.time, note: item.note }}
          finishLabel={es.reservations.save}
          secondaryLabel={es.reservations.cancel}
          plannedTime={item.plannedTime}
          suggestedSlot={item.suggestedSlot}
          findClosure={(time) => props.findClosure(item.reservationId, time)}
          findTimeDeficit={(time) => props.findTimeDeficit(item.reservationId, time)}
          buildPreviewLink={(booking) => props.buildPreviewLink(item.reservationId, booking)}
          onPreview={(booking) => {
            props.onPreview(item.reservationId, booking);
          }}
          onFinish={(booking) => {
            props.onSave(item.reservationId, booking);
          }}
          onSecondary={props.onCloseEditor}
        />
      ) : (
        canChange && (
          <div className={styles.actions}>
            <Button
              variant="secondary"
              aria-label={
                hasDetails
                  ? es.reservations.editLabel(item.title)
                  : es.reservations.addLabel(item.title)
              }
              onClick={() => {
                props.onEdit(item.reservationId);
              }}
            >
              {hasDetails ? es.reservations.edit : es.reservations.add}
            </Button>
            <Button
              variant="ghost"
              aria-label={es.reservations.unbookLabel(item.title)}
              onClick={() => {
                props.onUnbook(item.reservationId);
              }}
            >
              {es.reservations.unbook}
            </Button>
          </div>
        )
      )}
    </li>
  );
}
