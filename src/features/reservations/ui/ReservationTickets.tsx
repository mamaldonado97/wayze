import { useRef, useState } from 'react';
import { MAXIMUM_TICKET_MEGABYTES, type TicketRejection } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { useAddTicket, useTripTickets } from '../../trips';
import { readTicketFile } from '../model/ticketFile';
import { TicketRow } from './TicketRow';
import styles from './reservations.module.css';

interface ReservationTicketsProps {
  readonly tripId: string;
  readonly reservationId: string;
  /** The reservation's name, for the labels. */
  readonly title: string;
  /** Tickets are added to what is booked; the ones already there are always shown. */
  readonly isBooked: boolean;
  readonly canChange: boolean;
}

function describeRejection(name: string, rejection: TicketRejection): string {
  return rejection === 'notPdf'
    ? es.reservations.tickets.notPdf(name)
    : es.reservations.tickets.tooLarge(name, MAXIMUM_TICKET_MEGABYTES);
}

/** The PDF tickets of a reservation, inside its card. */
export function ReservationTickets(props: ReservationTicketsProps) {
  const { tripId, reservationId, title, canChange } = props;
  const ticketsQuery = useTripTickets(tripId);
  const addTicket = useAddTicket();
  const fileInput = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const tickets = (ticketsQuery.data ?? []).filter(
    (ticket) => ticket.reservationId === reservationId,
  );
  const canAdd = canChange && props.isBooked;

  async function addFiles(files: readonly File[]) {
    setProblems([]);
    for (const file of files) {
      const read = await readTicketFile(file, reservationId).catch(() => undefined);
      if (read?.ok === true) {
        addTicket.mutate({ tripId, ...read.value });
      } else {
        const problem =
          read === undefined
            ? es.reservations.tickets.unreadable(file.name)
            : describeRejection(file.name, read.error);
        setProblems((current) => [...current, problem]);
      }
    }
  }

  if (ticketsQuery.isError) {
    return (
      <div className={styles.tickets}>
        <p className={styles.hint}>{es.reservations.tickets.loadFailed}</p>
        <Button variant="secondary" onClick={() => void ticketsQuery.refetch()}>
          {es.common.retry}
        </Button>
      </div>
    );
  }
  if (tickets.length === 0 && !canAdd) {
    return null;
  }
  return (
    <div className={styles.tickets}>
      {tickets.length > 0 && (
        <ul className={styles.ticketList} aria-label={es.reservations.tickets.listLabel(title)}>
          {tickets.map((ticket) => (
            <TicketRow
              key={ticket.ticketId}
              tripId={tripId}
              ticket={ticket}
              canChange={canChange}
            />
          ))}
        </ul>
      )}
      {problems.length > 0 && (
        <div role="alert" className={styles.ticketProblems}>
          {problems.map((problem, index) => (
            <p key={index}>{problem}</p>
          ))}
        </div>
      )}
      {canAdd && (
        <div className={styles.actions}>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            aria-label={es.reservations.tickets.addLabel(title)}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              // So that choosing the same file again counts as a change.
              event.target.value = '';
              void addFiles(files);
            }}
          />
          <Button
            variant="secondary"
            iconName="plus"
            aria-label={es.reservations.tickets.addLabel(title)}
            onClick={() => fileInput.current?.click()}
          >
            {es.reservations.tickets.add}
          </Button>
        </div>
      )}
    </div>
  );
}
