import {
  findTicketRejection,
  type TicketContent,
  type TicketRejection,
  type TicketWithContent,
} from '../../../domain/trip';
import { fail, succeed, type Result } from '../../../shared/lib';

const PDF_TYPE = 'application/pdf';
// firestore.rules has the same limit.
const MAXIMUM_NAME_LENGTH = 200;
// The new tab needs a moment to read the file before its address stops working.
const OPENED_FILE_LIFETIME_MILLISECONDS = 60_000;

/** A chosen file as a new ticket of a reservation, or why it cannot be one. */
export async function readTicketFile(
  file: File,
  reservationId: string,
): Promise<Result<TicketWithContent, TicketRejection>> {
  const content = new Uint8Array(await file.arrayBuffer());
  const rejection = findTicketRejection(content);
  if (rejection !== undefined) {
    return fail(rejection);
  }
  return succeed({
    ticket: {
      ticketId: crypto.randomUUID(),
      reservationId,
      name: file.name.slice(0, MAXIMUM_NAME_LENGTH),
      sizeBytes: content.byteLength,
      addedAt: new Date().toISOString(),
    },
    content,
  });
}

export interface TicketFile {
  readonly name: string;
  readonly content: TicketContent;
}

function toShareData({ name, content }: TicketFile): ShareData {
  return { files: [new File([content], name, { type: PDF_TYPE })] };
}

export function canShareTicket(file: TicketFile): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare(toShareData(file));
}

/** The phone's own sheet: send it, print it, or save it among its files. */
export async function shareTicket(file: TicketFile): Promise<void> {
  // Rejects when the person closes the sheet, which is not a failure.
  await navigator.share(toShareData(file)).catch(() => undefined);
}

/**
 * Opens the PDF in a new tab. Must be called straight from the tap, with the
 * file already loaded, or the browser blocks the tab. An app installed on an
 * iPhone may refuse it all the same: the sheet to share it opens instead.
 */
export function openTicket(file: TicketFile): void {
  const url = URL.createObjectURL(new Blob([file.content], { type: PDF_TYPE }));
  const openedWindow = window.open(url, '_blank');
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, OPENED_FILE_LIFETIME_MILLISECONDS);
  if (openedWindow === null && canShareTicket(file)) {
    void shareTicket(file);
  }
}
