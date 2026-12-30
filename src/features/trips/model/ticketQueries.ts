import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import type {
  Ticket,
  TicketAddition,
  TicketReference,
  TicketStore,
  TripStorage,
} from '../../../domain/trip';
import { REPORTS_SAVE_FAILURE } from './tripQueries';
import { useTripRepository } from './TripRepositoryContext';

const ticketQueryKeys = {
  ofTrip: (tripId: string) => ['tickets', tripId] as const,
  content: ({ tripId, ticketId }: TicketReference) => ['ticketContent', tripId, ticketId] as const,
};

const NO_TICKETS: readonly Ticket[] = [];

function buildContentQuery(store: TicketStore, reference: TicketReference) {
  return queryOptions({
    queryKey: ticketQueryKeys.content(reference),
    queryFn: async () => {
      const content = await store.readTicketContent(reference);
      if (content === undefined) {
        // An error, and not an empty answer, so that it is tried again once back online.
        throw new Error('The ticket is not on this device and could not be downloaded');
      }
      return content;
    },
  });
}

export function useTripTickets(tripId: string) {
  const { tickets } = useTripRepository();
  return useQuery({
    queryKey: ticketQueryKeys.ofTrip(tripId),
    queryFn: () => tickets.listTickets(tripId),
  });
}

export function useTicketContent(reference: TicketReference) {
  const { tickets } = useTripRepository();
  return useQuery(buildContentQuery(tickets, reference));
}

/**
 * Follows the tickets others add, and downloads every file as soon as the trip
 * is opened: at the door of a museum there may be no connection.
 */
export function useTicketsReadyOffline(tripId: string, storage: TripStorage | undefined): void {
  const { tickets: store } = useTripRepository();
  const queryClient = useQueryClient();
  const isInAccount = storage?.kind === 'cloud';
  const tickets = useTripTickets(tripId).data ?? NO_TICKETS;
  useQueries({
    queries: isInAccount
      ? tickets.map(({ ticketId }) => buildContentQuery(store, { tripId, ticketId }))
      : [],
  });
  useEffect(
    () =>
      isInAccount
        ? store.subscribeToTickets?.(tripId, (current) => {
            queryClient.setQueryData(ticketQueryKeys.ofTrip(tripId), current);
          })
        : undefined,
    [isInAccount, store, queryClient, tripId],
  );
}

export function useAddTicket() {
  const { tickets } = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    meta: REPORTS_SAVE_FAILURE,
    mutationFn: (addition: TicketAddition) => tickets.addTicket(addition),
    onSuccess: (_result, { tripId, ticket, content }) => {
      const reference = { tripId, ticketId: ticket.ticketId };
      queryClient.setQueryData(buildContentQuery(tickets, reference).queryKey, content);
      return queryClient.invalidateQueries({ queryKey: ticketQueryKeys.ofTrip(tripId) });
    },
  });
}

export function useRemoveTicket() {
  const { tickets } = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    meta: REPORTS_SAVE_FAILURE,
    mutationFn: (reference: TicketReference) => tickets.removeTicket(reference),
    onSuccess: (_result, { tripId }) =>
      queryClient.invalidateQueries({ queryKey: ticketQueryKeys.ofTrip(tripId) }),
  });
}
