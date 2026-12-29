import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  appendDayChange,
  clearDayChanges,
  removeDayChange,
  type DayAdjustment,
  type DayChange,
} from '../../../domain/replanning';
import {
  applyBookingChange,
  applyStopVisitChange,
  applyStopVisitTimeChange,
  readStoredBookings,
  type MealSelectionChange,
  type BookingChange,
  type DayChangeAddition,
  type DayChangeRemoval,
  type DayChangesReset,
  type StopVisitChange,
  type StoredTrip,
  type TripSourceChange,
} from '../../../domain/trip';
import { useTripRepository } from './TripRepositoryContext';

export const tripQueryKeys = {
  all: ['trips'] as const,
  detail: (tripId: string) => ['trips', tripId] as const,
};

export function useTripList() {
  const repository = useTripRepository();
  return useQuery({ queryKey: tripQueryKeys.all, queryFn: () => repository.listTrips() });
}

/** One trip; resolves to `null` when it does not exist, so "not found" is not an error. */
export function useStoredTrip(tripId: string) {
  const repository = useTripRepository();
  return useQuery({
    queryKey: tripQueryKeys.detail(tripId),
    queryFn: async () => (await repository.getTrip(tripId)) ?? null,
  });
}

export function useSaveTrip() {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sourceText: string) => repository.saveTrip(sourceText),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tripQueryKeys.all }),
  });
}

/** Replaces what a saved trip is made of (its guide, say) and refreshes it everywhere. */
export function useReplaceTripSource() {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: TripSourceChange) => repository.replaceTripSource(change),
    onSuccess: async (result, change) => {
      if (result.ok) {
        queryClient.setQueryData(tripQueryKeys.detail(change.tripId), result.value);
      }
      await queryClient.invalidateQueries({ queryKey: tripQueryKeys.all });
    },
  });
}

/** Marks the changes shown before they are saved: the app says so if saving fails. */
export const REPORTS_SAVE_FAILURE = { reportsSaveFailure: true } as const;

export function useDeleteTrip() {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    meta: REPORTS_SAVE_FAILURE,
    mutationFn: (tripId: string) => repository.deleteTrip(tripId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tripQueryKeys.all }),
  });
}

export const TRIP_CHANGE_MUTATION_KEY = ['tripChange'] as const;

/**
 * Applies a change to the cached trip straight away and saves it in the
 * background, rolling back if saving fails.
 */
function useOptimisticTripChange<Change extends { readonly tripId: string }>(params: {
  readonly save: (change: Change) => Promise<void>;
  readonly apply: (storedTrip: StoredTrip, change: Change) => StoredTrip;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: TRIP_CHANGE_MUTATION_KEY,
    meta: REPORTS_SAVE_FAILURE,
    mutationFn: params.save,
    onMutate: async (change: Change) => {
      const queryKey = tripQueryKeys.detail(change.tripId);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<StoredTrip | null>(queryKey);
      if (previous) {
        queryClient.setQueryData<StoredTrip>(queryKey, params.apply(previous, change));
      }
      return { previous };
    },
    onError: (_error, change, context) => {
      queryClient.setQueryData(tripQueryKeys.detail(change.tripId), context?.previous);
    },
    // Only after the last of several quick changes: refreshing after an earlier one could
    // read the trip before a later one is saved, and briefly undo it on screen.
    // The whole ['trips'] prefix, because the list shows some of it too (pending reservations).
    onSettled: () =>
      queryClient.isMutating({ mutationKey: TRIP_CHANGE_MUTATION_KEY }) === 1
        ? queryClient.invalidateQueries({ queryKey: tripQueryKeys.all })
        : undefined,
  });
}

/** Saves the chosen meal option of a meal stop. */
export function useSelectMealOption() {
  const repository = useTripRepository();
  return useOptimisticTripChange<MealSelectionChange>({
    save: (change) => repository.selectMealOption(change),
    apply: (storedTrip, change) => ({
      ...storedTrip,
      mealSelections: { ...storedTrip.mealSelections, [change.stopId]: change.restaurantId },
    }),
  });
}

/** Marks a reservation as made (with optional time and note), or as pending again. */
export function useSetBooking() {
  const repository = useTripRepository();
  return useOptimisticTripChange<BookingChange>({
    save: (change) => repository.setBooking(change),
    apply: (storedTrip, change) => ({
      ...storedTrip,
      bookings: readStoredBookings(applyBookingChange(storedTrip.bookings, change)),
    }),
  });
}

/** Ticks stops off as visited, or back. */
export function useSetStopVisited() {
  const repository = useTripRepository();
  return useOptimisticTripChange<StopVisitChange>({
    save: (change) => repository.setStopVisited(change),
    apply: (storedTrip, change) => ({
      ...storedTrip,
      visitedStopIds: applyStopVisitChange(storedTrip.visitedStopIds, change),
      visitTimes: applyStopVisitTimeChange(storedTrip.visitTimes, change),
    }),
  });
}

/** A new change to a day, made now, with the adjustments of one tap. */
export function createDayChange(adjustments: readonly DayAdjustment[]): DayChange {
  return {
    changeId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    createdBy: undefined,
    adjustments,
  };
}

/** Adds a change to a day: a delay, or the stops chosen to recover time. */
export function useAddDayChange() {
  const repository = useTripRepository();
  return useOptimisticTripChange<DayChangeAddition>({
    save: (addition) => repository.addDayChange(addition),
    apply: (storedTrip, { date, change }) => ({
      ...storedTrip,
      dayChanges: appendDayChange(storedTrip.dayChanges, { date, change }),
    }),
  });
}

/** Takes one change of a day back («Deshacer»). */
export function useRemoveDayChange() {
  const repository = useTripRepository();
  return useOptimisticTripChange<DayChangeRemoval>({
    save: (removal) => repository.removeDayChange(removal),
    apply: (storedTrip, { date, changeId }) => ({
      ...storedTrip,
      dayChanges: removeDayChange(storedTrip.dayChanges, { date, changeId }),
    }),
  });
}

/** Takes every change of a day back («Volver al plan original»). */
export function useClearDayChanges() {
  const repository = useTripRepository();
  return useOptimisticTripChange<DayChangesReset>({
    save: (reset) => repository.clearDayChanges(reset),
    apply: (storedTrip, { date }) => ({
      ...storedTrip,
      dayChanges: clearDayChanges(storedTrip.dayChanges, date),
    }),
  });
}
