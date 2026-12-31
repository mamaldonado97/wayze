import { z } from 'zod';
import type { Trip } from '../../../../domain/trip';
import {
  serializeTripDocument,
  TRIP_DOCUMENT_FORMAT,
  tripDocumentEnvelopeSchema,
  tripRequestSchema,
  type ParsedTripRequest,
} from '../../../../schema';
import { validateSavedPlan } from './validatePlan';

function readJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The parts of a saved trip document, its form already read. */
export interface TripDocumentParts {
  readonly request: ParsedTripRequest;
  /** The form exactly as saved, to save it again unchanged. */
  readonly requestValue: unknown;
  readonly plan: unknown;
  readonly guide: unknown;
}

/** Splits a saved `sourceText` into its parts, or `undefined` if it is not a trip document. */
export function readTripDocument(sourceText: string): TripDocumentParts | undefined {
  const envelope = tripDocumentEnvelopeSchema.safeParse(readJson(sourceText));
  if (!envelope.success) {
    return undefined;
  }
  const request = tripRequestSchema.safeParse(envelope.data.solicitud);
  if (!request.success) {
    return undefined;
  }
  return {
    request: request.data,
    requestValue: envelope.data.solicitud,
    plan: envelope.data.plan,
    guide: envelope.data.guia,
  };
}

/**
 * The trip of a saved document (`sourceText`), validated exactly as when it was imported
 * (and with its calculated fields worked out again), or `undefined` if it is
 * no longer valid.
 */
export function parseStoredTrip(sourceText: string): Trip | undefined {
  const parts = readTripDocument(sourceText);
  return parts === undefined
    ? undefined
    : validateSavedPlan({ request: parts.request, plan: parts.plan, guide: parts.guide }).trip;
}

const planWithTripSchema = z.looseObject({ viaje: z.looseObject({}) });

/**
 * The `sourceText` of the same trip with another exchange rate, everything else
 * as it was, or `undefined` if it is not a trip document.
 */
export function replaceExchangeRate(sourceText: string, unitsPerEuro: number): string | undefined {
  const parts = readTripDocument(sourceText);
  const plan = planWithTripSchema.safeParse(parts?.plan);
  if (parts === undefined || !plan.success) {
    return undefined;
  }
  return buildTripDocumentText({
    request: parts.requestValue,
    plan: { ...plan.data, viaje: { ...plan.data.viaje, tipo_cambio_eur: unitsPerEuro } },
    guide: parts.guide,
  });
}

/** The `sourceText` to save for a validated v4 plan, optionally with its guide. */
export function buildTripDocumentText(params: {
  /** The trip form as JSON, in the shape of `tripRequestSchema`. */
  readonly request: unknown;
  readonly plan: unknown;
  readonly guide?: unknown;
}): string {
  return serializeTripDocument({
    formato: TRIP_DOCUMENT_FORMAT,
    solicitud: params.request,
    plan: params.plan,
    ...(params.guide === undefined ? {} : { guia: params.guide }),
  });
}
