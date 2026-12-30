import {
  Bytes,
  collection,
  doc,
  getDocFromCache,
  getDocs,
  getDoc,
  onSnapshot,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type QuerySnapshot,
} from 'firebase/firestore';
import { z } from 'zod';
import {
  sortTickets,
  type Ticket,
  type TicketAddition,
  type TicketContent,
  type TicketStore,
} from '../../domain/trip';
import { TICKET_CHUNKS, TICKETS, TRIPS } from './firestoreCollections';

/**
 * A Firestore document holds up to 1 MiB, so a file is split into several
 * (ADR 0024). firestore.rules has the same limit.
 */
const TICKET_CHUNK_BYTES = 900_000;

const ticketDocumentSchema = z.object({
  reservationId: z.string(),
  name: z.string(),
  sizeBytes: z.number(),
  chunkCount: z.number().int().positive(),
  addedAt: z.string(),
});

const ticketChunkSchema = z.object({
  content: z.custom<Bytes>((value) => value instanceof Bytes),
});

export interface CloudTicketStoreDependencies {
  readonly firestore: Firestore;
  readonly onWriteError: (error: unknown) => void;
}

interface TicketPath {
  readonly firestore: Firestore;
  readonly tripId: string;
  readonly ticketId: string;
}

export function getTicketReference({ firestore, tripId, ticketId }: TicketPath) {
  return doc(firestore, TRIPS, tripId, TICKETS, ticketId);
}

function listChunkReferences(ticket: DocumentReference, chunkCount: number): DocumentReference[] {
  return Array.from({ length: chunkCount }, (_, index) =>
    doc(ticket, TICKET_CHUNKS, String(index)),
  );
}

/** The ticket and the pieces of its file, from the ticket's document. */
function listTicketDocuments(snapshot: DocumentSnapshot): DocumentReference[] {
  const parsed = ticketDocumentSchema.safeParse(snapshot.data());
  return [
    ...listChunkReferences(snapshot.ref, parsed.success ? parsed.data.chunkCount : 0),
    snapshot.ref,
  ];
}

/** Everything the tickets of a trip take up, to delete it along with the trip. */
export async function listTicketDocumentsOfTrip(
  firestore: Firestore,
  tripId: string,
): Promise<DocumentReference[]> {
  const tickets = await getDocs(collection(firestore, TRIPS, tripId, TICKETS));
  return tickets.docs.flatMap(listTicketDocuments);
}

/** One batch, so that nobody ever sees a ticket without its whole file. */
export function commitTicket(
  firestore: Firestore,
  { tripId, ticket, content }: TicketAddition,
): Promise<void> {
  const { ticketId, reservationId, name, sizeBytes, addedAt } = ticket;
  const reference = getTicketReference({ firestore, tripId, ticketId });
  const chunkCount = Math.ceil(content.byteLength / TICKET_CHUNK_BYTES);
  const batch = writeBatch(firestore);
  batch.set(reference, { reservationId, name, sizeBytes, chunkCount, addedAt });
  listChunkReferences(reference, chunkCount).forEach((chunk, index) => {
    const start = index * TICKET_CHUNK_BYTES;
    batch.set(chunk, {
      content: Bytes.fromUint8Array(content.slice(start, start + TICKET_CHUNK_BYTES)),
    });
  });
  return batch.commit();
}

/** A ticket never changes once added, so the copy on this device is as good as the server's. */
async function readUnchangingDocument(
  reference: DocumentReference,
): Promise<DocumentSnapshot | undefined> {
  try {
    const cached = await getDocFromCache(reference);
    if (cached.exists()) {
      return cached;
    }
  } catch {
    // Not on this device yet.
  }
  try {
    return await getDoc(reference);
  } catch {
    return undefined;
  }
}

function joinChunks(chunks: readonly Uint8Array[]): TicketContent {
  const content = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    content.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return content;
}

function toTickets(snapshot: QuerySnapshot): Ticket[] {
  return sortTickets(
    snapshot.docs.flatMap((ticket) => {
      const parsed = ticketDocumentSchema.safeParse(ticket.data());
      if (!parsed.success) {
        return [];
      }
      const { reservationId, name, sizeBytes, addedAt } = parsed.data;
      return [{ ticketId: ticket.id, reservationId, name, sizeBytes, addedAt }];
    }),
  );
}

/**
 * Tickets of the account's trips, inside Firestore. Like the rest of the
 * trip, they are kept on this device once read, and writes are not awaited.
 */
export function createCloudTicketStore(dependencies: CloudTicketStoreDependencies): TicketStore {
  const { firestore, onWriteError } = dependencies;
  const ticketsOf = (tripId: string) => collection(firestore, TRIPS, tripId, TICKETS);

  return {
    listTickets: async (tripId) => toTickets(await getDocs(ticketsOf(tripId))),

    readTicketContent: async ({ tripId, ticketId }) => {
      const reference = getTicketReference({ firestore, tripId, ticketId });
      const ticket = ticketDocumentSchema.safeParse(
        (await readUnchangingDocument(reference))?.data(),
      );
      if (!ticket.success) {
        return undefined;
      }
      const snapshots = await Promise.all(
        listChunkReferences(reference, ticket.data.chunkCount).map(readUnchangingDocument),
      );
      const chunks = snapshots.flatMap((snapshot) => {
        const chunk = ticketChunkSchema.safeParse(snapshot?.data());
        return chunk.success ? [chunk.data.content.toUint8Array()] : [];
      });
      return chunks.length === ticket.data.chunkCount ? joinChunks(chunks) : undefined;
    },

    addTicket: (addition) => {
      commitTicket(firestore, addition).catch(onWriteError);
      return Promise.resolve();
    },

    removeTicket: async ({ tripId, ticketId }) => {
      const snapshot = await readUnchangingDocument(
        getTicketReference({ firestore, tripId, ticketId }),
      );
      if (snapshot?.exists() === true) {
        const batch = writeBatch(firestore);
        listTicketDocuments(snapshot).forEach((reference) => batch.delete(reference));
        batch.commit().catch(onWriteError);
      }
    },

    subscribeToTickets: (tripId, onChange) =>
      onSnapshot(
        ticketsOf(tripId),
        (snapshot) => {
          onChange(toTickets(snapshot));
        },
        // Losing access closes the trip itself (subscribeToTrip).
        () => undefined,
      ),
  };
}
