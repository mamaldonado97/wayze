import {
  appendDayChange,
  clearDayChanges,
  removeDayChange,
  type DayChangesByDate,
} from '../../domain/replanning';
import {
  applyBookingChange,
  applyStopVisitChange,
  readStoredBookings,
  type StoredTrip,
  type Trip,
  type TripRepository,
} from '../../domain/trip';
import { readStoredDayChanges } from '../../schema';
import { fail, succeed } from '../../shared/lib';
import { storedTripRecordSchema, type EasyTravelDatabase, type StoredTripRecord } from './database';

export interface TripRepositoryDependencies {
  readonly database: EasyTravelDatabase;
  /**
   * Turns a prompt output into a trip, or `undefined` if it has errors.
   * Injected so that storage does not depend on the import feature.
   */
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  readonly createTripId?: () => string;
  readonly now?: () => Date;
}

/**
 * Trips on this device. IndexedDB keeps the prompt output and it is
 * validated again on every read, as an import is.
 */
export function createTripRepository(dependencies: TripRepositoryDependencies): TripRepository {
  const { database, parseTrip } = dependencies;
  const createTripId = dependencies.createTripId ?? (() => crypto.randomUUID());
  const timestamp = () => (dependencies.now?.() ?? new Date()).toISOString();

  function toStoredTrip(row: unknown): StoredTrip | undefined {
    const record = storedTripRecordSchema.safeParse(row);
    const trip = record.success ? parseTrip(record.data.sourceText) : undefined;
    if (!record.success || trip === undefined) {
      return undefined;
    }
    return {
      tripId: record.data.tripId,
      trip,
      sourceText: record.data.sourceText,
      mealSelections: record.data.mealSelections,
      bookings: readStoredBookings(record.data.bookings),
      dayChanges: readStoredDayChanges(record.data.dayChanges),
      visitedStopIds: record.data.visitedStopIds,
      savedAt: record.data.savedAt,
      storage: { kind: 'device' },
    };
  }

  async function readRecord(tripId: string): Promise<StoredTripRecord | undefined> {
    const record = storedTripRecordSchema.safeParse(await database.trips.get(tripId));
    return record.success ? record.data : undefined;
  }

  async function changeDays(
    tripId: string,
    change: (dayChanges: DayChangesByDate) => DayChangesByDate,
  ): Promise<void> {
    const record = await readRecord(tripId);
    if (record !== undefined) {
      await database.trips.put({
        ...record,
        dayChanges: change(readStoredDayChanges(record.dayChanges)),
      });
    }
  }

  return {
    listTrips: async () => {
      const rows = await database.trips.toArray();
      return rows
        .map(toStoredTrip)
        .filter((storedTrip) => storedTrip !== undefined)
        .sort((first, second) =>
          first.trip.overview.startDate.localeCompare(second.trip.overview.startDate),
        );
    },
    getTrip: async (tripId) => toStoredTrip(await database.trips.get(tripId)),
    replaceTripSource: async ({ tripId, sourceText }) => {
      const record = await readRecord(tripId);
      if (record === undefined) {
        return fail('notFound');
      }
      if (parseTrip(sourceText) === undefined) {
        return fail('invalidTrip');
      }
      const updatedRecord: StoredTripRecord = { ...record, sourceText, savedAt: timestamp() };
      await database.trips.put(updatedRecord);
      const storedTrip = toStoredTrip(updatedRecord);
      return storedTrip === undefined ? fail('invalidTrip') : succeed(storedTrip);
    },
    saveTrip: async (sourceText) => {
      if (parseTrip(sourceText) === undefined) {
        return fail('invalidTrip');
      }
      const record: StoredTripRecord = {
        tripId: createTripId(),
        sourceText,
        mealSelections: {},
        visitedStopIds: [],
        bookings: {},
        dayChanges: {},
        savedAt: timestamp(),
      };
      await database.trips.put(record);
      const storedTrip = toStoredTrip(record);
      return storedTrip === undefined ? fail('invalidTrip') : succeed(storedTrip);
    },
    deleteTrip: async (tripId) => {
      await database.trips.delete(tripId);
    },
    selectMealOption: async ({ tripId, stopId, restaurantId }) => {
      const record = await readRecord(tripId);
      if (record !== undefined) {
        await database.trips.put({
          ...record,
          mealSelections: { ...record.mealSelections, [stopId]: restaurantId },
        });
      }
    },
    setBooking: async ({ tripId, reservationId, booking }) => {
      const record = await readRecord(tripId);
      if (record !== undefined) {
        await database.trips.put({
          ...record,
          bookings: applyBookingChange(record.bookings, { reservationId, booking }),
        });
      }
    },
    addDayChange: ({ tripId, date, change }) =>
      changeDays(tripId, (dayChanges) => appendDayChange(dayChanges, { date, change })),
    removeDayChange: ({ tripId, date, changeId }) =>
      changeDays(tripId, (dayChanges) => removeDayChange(dayChanges, { date, changeId })),
    clearDayChanges: ({ tripId, date }) =>
      changeDays(tripId, (dayChanges) => clearDayChanges(dayChanges, date)),
    setStopVisited: async (change) => {
      const record = await readRecord(change.tripId);
      if (record !== undefined) {
        await database.trips.put({
          ...record,
          visitedStopIds: applyStopVisitChange(record.visitedStopIds, change),
        });
      }
    },
  };
}
