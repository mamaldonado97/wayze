import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { parseIsoDate } from '../../../domain/schedule';
import type { StoredTrip, TripRepository } from '../../../domain/trip';
import { TRIP_CHANGE_MUTATION_KEY, tripQueryKeys } from './tripQueries';
import { useDeviceTripRepository, useTripRepository } from './TripRepositoryContext';

const deviceTripsQueryKey = ['deviceTrips'] as const;

/**
 * Shows changes made elsewhere (another device, someone the trip is shared
 * with) as soon as they arrive, for repositories with live data. Not while a
 * change of ours is being saved: the screen already shows it, a snapshot from
 * an earlier write would briefly undo it, and the trip is read again once saved.
 */
export function useTripLiveUpdates(tripId: string): void {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      repository.subscribeToTrip?.(tripId, (storedTrip) => {
        if (queryClient.isMutating({ mutationKey: TRIP_CHANGE_MUTATION_KEY }) === 0) {
          queryClient.setQueryData(tripQueryKeys.detail(tripId), storedTrip ?? null);
        }
      }),
    [repository, queryClient, tripId],
  );
}

/** The visited stops of a trip, in groups ticked off at the same time (or at an unknown one). */
function groupStopsByVisitTime(
  storedTrip: StoredTrip,
): { readonly visitedAt: string | undefined; readonly stopIds: string[] }[] {
  const stopIdsByTime = new Map<string | undefined, string[]>();
  for (const stopId of storedTrip.visitedStopIds) {
    const visitedAt = storedTrip.visitTimes[stopId];
    stopIdsByTime.set(visitedAt, [...(stopIdsByTime.get(visitedAt) ?? []), stopId]);
  }
  return [...stopIdsByTime].map(([visitedAt, stopIds]) => ({ visitedAt, stopIds }));
}

/** Copies one device trip, with its meal choices, bookings, day changes and visits, into the account. */
async function uploadDeviceTrip(params: {
  readonly storedTrip: StoredTrip;
  readonly account: TripRepository;
  readonly device: TripRepository;
}): Promise<boolean> {
  const { storedTrip, account, device } = params;
  const saved = await account.saveTrip(storedTrip.sourceText);
  if (!saved.ok) {
    return false;
  }
  const { tripId } = saved.value;
  await Promise.all([
    ...Object.entries(storedTrip.mealSelections).map(([stopId, restaurantId]) =>
      account.selectMealOption({ tripId, stopId, restaurantId }),
    ),
    ...groupStopsByVisitTime(storedTrip).map(({ visitedAt, stopIds }) =>
      account.setStopVisited({ tripId, stopIds, isVisited: true, visitedAt }),
    ),
    ...Object.entries(storedTrip.bookings).map(([reservationId, booking]) =>
      account.setBooking({ tripId, reservationId, booking }),
    ),
    // Started in order, so each day keeps its changes oldest first.
    ...Object.entries(storedTrip.dayChanges).flatMap(([dateText, changes]) => {
      const date = parseIsoDate(dateText);
      return date.ok
        ? changes.map((change) => account.addDayChange({ tripId, date: date.value, change }))
        : [];
    }),
  ]);
  await device.deleteTrip(storedTrip.tripId);
  return true;
}

/**
 * Trips saved on this device before signing in (or without an account), and
 * a way to move them all into the account. Empty when not signed in.
 */
export function useDeviceTripUpload() {
  const account = useTripRepository();
  const device = useDeviceTripRepository();
  const queryClient = useQueryClient();
  const deviceTrips = useQuery({
    queryKey: deviceTripsQueryKey,
    queryFn: () => device?.listTrips() ?? Promise.resolve([]),
    enabled: device !== undefined,
  });
  const upload = useMutation({
    mutationFn: async (storedTrips: readonly StoredTrip[]) => {
      if (device === undefined) {
        return 0;
      }
      let uploadedCount = 0;
      // One after another: each upload reads and deletes from the same device store.
      for (const storedTrip of storedTrips) {
        if (await uploadDeviceTrip({ storedTrip, account, device })) {
          uploadedCount += 1;
        }
      }
      return uploadedCount;
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: deviceTripsQueryKey });
      await queryClient.invalidateQueries({ queryKey: tripQueryKeys.all });
    },
  });
  return { deviceTrips: deviceTrips.data ?? [], upload };
}
