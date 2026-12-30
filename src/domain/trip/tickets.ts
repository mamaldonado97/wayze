/** A PDF ticket attached to a reservation; its content is read apart, as it is far larger. */
export interface Ticket {
  readonly ticketId: string;
  /** See `listReservations`. */
  readonly reservationId: string;
  /** The name of the file. */
  readonly name: string;
  readonly sizeBytes: number;
  /** ISO timestamp. */
  readonly addedAt: string;
}

/** The bytes of a PDF. */
export type TicketContent = Uint8Array<ArrayBuffer>;

export interface TicketWithContent {
  readonly ticket: Ticket;
  readonly content: TicketContent;
}

export interface TicketReference {
  readonly tripId: string;
  readonly ticketId: string;
}

export interface TicketAddition extends TicketWithContent {
  readonly tripId: string;
}

/**
 * The tickets of the trips, kept where the trips are. They belong to the trip,
 * like its bookings: everyone on it sees them, and whoever can edit it
 * (`canEditTrip`) adds and removes them.
 */
export interface TicketStore {
  /** Oldest first. */
  listTickets(tripId: string): Promise<readonly Ticket[]>;
  /** `undefined` if it does not exist, or has not reached this device and there is no connection. */
  readTicketContent(reference: TicketReference): Promise<TicketContent | undefined>;
  addTicket(addition: TicketAddition): Promise<void>;
  removeTicket(reference: TicketReference): Promise<void>;
  /** Tells about tickets added or removed elsewhere. Only stores with live data offer it. */
  subscribeToTickets?(tripId: string, onChange: (tickets: readonly Ticket[]) => void): () => void;
}

const BYTES_PER_MEGABYTE = 1024 * 1024;
export const MAXIMUM_TICKET_MEGABYTES = 5;
/** firestore.rules has the same limit. */
export const MAXIMUM_TICKET_BYTES = MAXIMUM_TICKET_MEGABYTES * BYTES_PER_MEGABYTE;

export type TicketRejection = 'notPdf' | 'tooLarge';

const PDF_SIGNATURE = '%PDF-';
// Readers accept some bytes before the signature, and some generators write them.
const PDF_SIGNATURE_SEARCH_BYTES = 1024;

/** Why a file cannot be kept as a ticket; `undefined` when it can. Looks inside: names and types lie. */
export function findTicketRejection(content: TicketContent): TicketRejection | undefined {
  if (content.byteLength > MAXIMUM_TICKET_BYTES) {
    return 'tooLarge';
  }
  const start = String.fromCharCode(...content.subarray(0, PDF_SIGNATURE_SEARCH_BYTES));
  return start.includes(PDF_SIGNATURE) ? undefined : 'notPdf';
}

/** Oldest first, and always in the same order for those added at once. */
export function sortTickets(tickets: readonly Ticket[]): Ticket[] {
  return [...tickets].sort(
    (first, second) =>
      first.addedAt.localeCompare(second.addedAt) || first.name.localeCompare(second.name),
  );
}
