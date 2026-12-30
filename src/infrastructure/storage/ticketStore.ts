import { sortTickets, type Ticket, type TicketStore } from '../../domain/trip';
import {
  ticketContentRecordSchema,
  ticketRecordSchema,
  type EasyTravelDatabase,
  type TicketContentRecord,
  type TicketRecord,
} from './database';

function toTickets(row: unknown): Ticket[] {
  const record = ticketRecordSchema.safeParse(row);
  if (!record.success) {
    return [];
  }
  const { ticketId, reservationId, name, sizeBytes, addedAt } = record.data;
  return [{ ticketId, reservationId, name, sizeBytes, addedAt }];
}

/** Tickets on this device. The files have their own table, so that listing does not load them. */
export function createTicketStore(database: EasyTravelDatabase): TicketStore {
  const tables = [database.tickets, database.ticketContents];
  return {
    listTickets: async (tripId) => {
      const rows = await database.tickets.where({ tripId }).toArray();
      return sortTickets(rows.flatMap(toTickets));
    },
    readTicketContent: async ({ ticketId }) => {
      const record = ticketContentRecordSchema.safeParse(
        await database.ticketContents.get(ticketId),
      );
      return record.success ? new Uint8Array(record.data.content) : undefined;
    },
    addTicket: ({ tripId, ticket, content }) =>
      database.transaction('rw', tables, async () => {
        const record: TicketRecord = { ...ticket, tripId };
        const contentRecord: TicketContentRecord = { ticketId: ticket.ticketId, tripId, content };
        await database.tickets.put(record);
        await database.ticketContents.put(contentRecord);
      }),
    removeTicket: ({ ticketId }) =>
      database.transaction('rw', tables, async () => {
        await database.tickets.delete(ticketId);
        await database.ticketContents.delete(ticketId);
      }),
  };
}
