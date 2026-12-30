import { describe, expect, it } from 'vitest';
import {
  findTicketRejection,
  MAXIMUM_TICKET_BYTES,
  sortTickets,
  type Ticket,
} from '../src/domain/trip';

function toBytes(text: string) {
  return new TextEncoder().encode(text);
}

function ticketAt(ticketId: string, name: string, addedAt: string): Ticket {
  return { ticketId, reservationId: 'L11', name, sizeBytes: 1, addedAt };
}

describe('findTicketRejection', () => {
  it('accepts a PDF, also with a few bytes before its signature', () => {
    expect(findTicketRejection(toBytes('%PDF-1.7 …'))).toBeUndefined();
    expect(findTicketRejection(toBytes('\n\n%PDF-1.4 …'))).toBeUndefined();
  });

  it('refuses anything else, whatever its name says, and an empty file', () => {
    expect(findTicketRejection(toBytes('<html><script>'))).toBe('notPdf');
    expect(findTicketRejection(toBytes(''))).toBe('notPdf');
  });

  it('refuses only what is over the maximum size', () => {
    const largest = new Uint8Array(MAXIMUM_TICKET_BYTES);
    largest.set(toBytes('%PDF-'));
    expect(findTicketRejection(largest)).toBeUndefined();
    expect(findTicketRejection(new Uint8Array(MAXIMUM_TICKET_BYTES + 1))).toBe('tooLarge');
  });
});

describe('sortTickets', () => {
  it('puts the oldest first, by name when added at once', () => {
    const sorted = sortTickets([
      ticketAt('3', 'a.pdf', '2026-12-02'),
      ticketAt('2', 'luis.pdf', '2026-12-01'),
      ticketAt('1', 'ana.pdf', '2026-12-01'),
    ]);
    expect(sorted.map(({ ticketId }) => ticketId)).toEqual(['1', '2', '3']);
  });
});
