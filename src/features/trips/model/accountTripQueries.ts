import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { StoredTrip, TicketWithContent, TripList, TripRepository } from '../../../domain/trip';
import { REPORTS_SAVE_FAILURE, TRIP_CHANGE_MUTATION_KEY, tripQueryKeys } from './tripQueries';
import { useDeviceTripRepository, useTripRepository } from './TripRepositoryContext';

const deviceTripsQueryKey = ['deviceTrips'] as const;
const NO_TRIPS: TripList = { trips: [], unreadableTrips: [] };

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

/** The tickets of a trip with their files; `undefined` if one cannot be read. */
async function readTickets(repository: TripRepository, tripId: string) {
  const tickets: TicketWithContent[] = [];
  for (const ticket of await repository.tickets.listTickets(tripId)) {
    const { ticketId } = ticket;
    const content = await repository.tickets.readTicketContent({ tripId, ticketId });
    if (content === undefined) {
      return undefined;
    }
    tickets.push({ ticket, content });
  }
  return tickets;
}

/**
 * Moves one device trip, with everything chosen on it and its tickets, into the account. The
 * device's copy is only deleted once the server has accepted the trip.
 */
async function uploadDeviceTrip(params: {
  readonly storedTrip: StoredTrip;
  readonly account: TripRepository;
  readonly device: TripRepository;
}): Promise<boolean> {
  const { storedTrip, account, device } = params;
  const tickets = await readTickets(device, storedTrip.tripId);
  if (tickets === undefined) {
    return false;
  }
  const uploaded = await account.uploadTrip?.(storedTrip, tickets);
  if (uploaded?.ok !== true) {
    return false;
  }
  await device.deleteTrip(storedTrip.tripId);
  return true;
}

/** The trips still only on this device while signed in; none without an account. */
export function useDeviceTripList(): TripList {
  const device = useDeviceTripRepository();
  const deviceTrips = useQuery({
    queryKey: deviceTripsQueryKey,
    queryFn: () => device?.listTrips() ?? Promise.resolve(NO_TRIPS),
    enabled: device !== undefined,
  });
  return deviceTrips.data ?? NO_TRIPS;
}

/** Deletes a trip from this device while signed in. */
export function useDeleteDeviceTrip() {
  const device = useDeviceTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    meta: REPORTS_SAVE_FAILURE,
    mutationFn: (tripId: string) => device?.deleteTrip(tripId) ?? Promise.resolve(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: deviceTripsQueryKey }),
  });
}

/**
 * Trips saved on this device before signing in (or without an account), and
 * a way to move them all into the account. Empty when not signed in.
 */
export function useDeviceTripUpload() {
  const account = useTripRepository();
  const device = useDeviceTripRepository();
  const queryClient = useQueryClient();
  const deviceTrips = useDeviceTripList();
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
  return { deviceTrips: deviceTrips.trips, upload };
}
