import { z } from 'zod';

/** Value of `formato` in a trip saved by the app in v4. */
export const TRIP_DOCUMENT_FORMAT = 'wayze-v4';

/**
 * A v4 trip as it is saved (`sourceText`): the form, the AI's plan and the
 * optional guide, exactly as validated. Calculated fields are not saved; they
 * are worked out again on every read.
 */
export interface TripDocument {
  readonly formato: typeof TRIP_DOCUMENT_FORMAT;
  readonly solicitud: unknown;
  readonly plan: unknown;
  readonly guia?: unknown;
}

/** Only the envelope; each part is validated by its own contract. */
export const tripDocumentEnvelopeSchema = z.object({
  formato: z.literal(TRIP_DOCUMENT_FORMAT),
  solicitud: z.unknown(),
  plan: z.unknown(),
  guia: z.unknown().optional(),
});

const savedDestinationSchema = z.object({ solicitud: z.object({ destino: z.string().min(1) }) });

/** The destination of a saved trip, even if the rest of it is no longer valid. */
export function readSavedDestination(sourceText: string): string | undefined {
  try {
    const parsed = savedDestinationSchema.safeParse(JSON.parse(sourceText));
    return parsed.success ? parsed.data.solicitud.destino : undefined;
  } catch {
    return undefined;
  }
}

export function serializeTripDocument(document: TripDocument): string {
  return JSON.stringify(document);
}
