import Dexie, { type Table } from 'dexie';
import { z } from 'zod';

export const DATABASE_NAME = 'easytravel';

/**
 * A trip on this device: the prompt output it came from, plus the traveller's
 * choices. Records from v1 may still carry a `storage` field pointing to a
 * Google Sheet; Zod drops it and they read as device trips, with the last
 * copy of the Sheet that was downloaded.
 */
export const storedTripRecordSchema = z.object({
  tripId: z.string().min(1),
  sourceText: z.string(),
  mealSelections: z.record(z.string(), z.string()),
  // Added after the first records were written; older ones read as "nothing visited".
  visitedStopIds: z.array(z.string()).default([]),
  // When each stop was ticked off (ISO); added later still, so older ticks have no time.
  visitTimes: z.record(z.string(), z.string()).default({}),
  // Reservations marked as made, by reservationId, each with an optional time and note.
  bookings: z
    .record(z.string(), z.object({ time: z.string().optional(), note: z.string().optional() }))
    .default({}),
  // Day changes by date (ADR 0016), read leniently by readStoredDayChanges.
  dayChanges: z.unknown().optional(),
  savedAt: z.string(),
});
export type StoredTripRecord = z.infer<typeof storedTripRecordSchema>;

/**
 * The trip being planned (v4), kept until it becomes a trip. Its parts are
 * `unknown` here: the planner validates them with its own schemas.
 */
export const plannerDraftRecordSchema = z.object({
  draftId: z.string().min(1),
  step: z.string(),
  form: z.unknown(),
  request: z.unknown().optional(),
  answerText: z.string(),
  updatedAt: z.string(),
});
export type PlannerDraftRecord = z.infer<typeof plannerDraftRecordSchema>;

/** The guide being added to a trip, one per trip, kept until it is saved. */
export const guideDraftRecordSchema = z.object({
  draftId: z.string().min(1),
  step: z.string(),
  answerText: z.string(),
  updatedAt: z.string(),
});
export type GuideDraftRecord = z.infer<typeof guideDraftRecordSchema>;

/**
 * IndexedDB through Dexie. Rows are typed `unknown` on purpose: whatever comes
 * back from the browser's storage is parsed with Zod before use.
 */
export class EasyTravelDatabase extends Dexie {
  trips!: Table<unknown, string>;
  importDrafts!: Table<unknown, string>;

  constructor(databaseName = DATABASE_NAME) {
    super(databaseName);
    this.version(1).stores({ trips: 'tripId', importDrafts: 'draftId' });
  }
}
