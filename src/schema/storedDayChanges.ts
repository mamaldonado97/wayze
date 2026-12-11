import { z } from 'zod';
import type { DayAdjustment, DayChange, DayChangesByDate } from '../domain/replanning';

const stopModeSchema = z.enum(['normal', 'passingBy', 'skipped']);
const minutesSchema = z.number().int().nonnegative();

const dayAdjustmentSchema: z.ZodType<DayAdjustment> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('delay'), stopId: z.string(), minutes: minutesSchema }),
  z.object({ kind: z.literal('stopMode'), stopId: z.string(), mode: stopModeSchema }),
  z.object({ kind: z.literal('giveUpBooking'), stopId: z.string(), fixedStart: minutesSchema }),
  z.object({ kind: z.literal('mealDuration'), stopId: z.string(), minutes: minutesSchema }),
]);

const dayChangeSchema = z.object({
  changeId: z.string().min(1),
  createdAt: z.string(),
  createdBy: z.string().optional(),
  adjustments: z.array(dayAdjustmentSchema),
});

/** A day change as storage keeps it: without empty keys, which Firestore does not accept. */
export interface StoredDayChange {
  changeId: string;
  createdAt: string;
  createdBy?: string;
  adjustments: DayAdjustment[];
}

export function toStoredDayChange(change: DayChange): StoredDayChange {
  return {
    changeId: change.changeId,
    createdAt: change.createdAt,
    ...(change.createdBy === undefined ? {} : { createdBy: change.createdBy }),
    adjustments: [...change.adjustments],
  };
}

function readDayChange(value: unknown): DayChange[] {
  const parsed = dayChangeSchema.safeParse(value);
  return parsed.success ? [{ ...parsed.data, createdBy: parsed.data.createdBy }] : [];
}

/**
 * The day changes of a stored trip (IndexedDB or Firestore). Storage is a
 * boundary: a change that does not read (written by a newer version of the
 * app, say) is left out instead of making the whole trip unreadable.
 */
export function readStoredDayChanges(value: unknown): DayChangesByDate {
  const byDate = z.record(z.string(), z.array(z.unknown())).safeParse(value);
  if (!byDate.success) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(byDate.data)
      .map(([date, changes]) => [date, changes.flatMap(readDayChange)] as const)
      .filter(([, changes]) => changes.length > 0),
  );
}
