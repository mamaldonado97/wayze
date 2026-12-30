import type { Ticket } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Button, Icon } from '../../../shared/ui';
import { useRemoveTicket, useTicketContent } from '../../trips';
import { canShareTicket, openTicket, shareTicket } from '../model/ticketFile';
import styles from './reservations.module.css';

interface TicketRowProps {
  readonly tripId: string;
  readonly ticket: Ticket;
  /** `false` for someone who can only look at the trip. */
  readonly canChange: boolean;
}

/** One PDF: tap its name to open it. */
export function TicketRow({ tripId, ticket, canChange }: TicketRowProps) {
  const { ticketId, name } = ticket;
  const contentQuery = useTicketContent({ tripId, ticketId });
  const removeTicket = useRemoveTicket();
  const file = contentQuery.data === undefined ? undefined : { name, content: contentQuery.data };

  function confirmAndRemove() {
    if (window.confirm(es.reservations.tickets.removeConfirmation(name))) {
      removeTicket.mutate({ tripId, ticketId });
    }
  }

  return (
    <li className={styles.ticket}>
      <button
        type="button"
        className={styles.ticketOpen}
        aria-label={es.reservations.tickets.openLabel(name)}
        disabled={contentQuery.isFetching}
        onClick={() => {
          if (file === undefined) {
            void contentQuery.refetch();
          } else {
            openTicket(file);
          }
        }}
      >
        <Icon name="ticket" />
        <span className={styles.ticketText}>
          <span className={styles.ticketName}>{name}</span>
          {file === undefined && (
            <span className={styles.ticketStatus}>
              {contentQuery.isFetching
                ? es.reservations.tickets.downloading
                : es.reservations.tickets.notDownloaded}
            </span>
          )}
        </span>
      </button>
      {file !== undefined && canShareTicket(file) && (
        <Button
          variant="ghost"
          isIconOnly
          iconName="share"
          aria-label={es.reservations.tickets.shareLabel(name)}
          onClick={() => void shareTicket(file)}
        />
      )}
      {canChange && (
        <Button
          variant="ghost"
          isIconOnly
          iconName="trash"
          aria-label={es.reservations.tickets.removeLabel(name)}
          disabled={removeTicket.isPending}
          onClick={confirmAndRemove}
        />
      )}
    </li>
  );
}
