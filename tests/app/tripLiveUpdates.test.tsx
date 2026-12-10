import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { IsoDate } from '../../src/domain/schedule';
import type { StoredTrip } from '../../src/domain/trip';
import { parseStoredTrip } from '../../src/features/import';
import {
  createDayChange,
  tripQueryKeys,
  TripRepositoryProvider,
  useRemoveDayChange,
  useTripLiveUpdates,
} from '../../src/features/trips';
import { createTripRepository } from '../../src/infrastructure/storage';
import { lisbonText } from '../fixtures/lisbonTrip';
import { createTestDatabase } from './renderApp';

const LAST_DAY = '2026-12-13' as IsoDate;

/**
 * Undoing a change with an account: the removal is still being written when
 * Firestore reports the trip as it was, with the change. That must not put it
 * back on screen, even for a moment.
 */
describe('live updates while a change is being saved', () => {
  it('do not bring back a change that is being undone', async () => {
    const repository = createTripRepository({
      database: createTestDatabase(),
      parseTrip: parseStoredTrip,
    });
    const saved = await repository.saveTrip(lisbonText);
    if (!saved.ok) {
      throw new Error('The Lisbon fixture does not save');
    }
    const change = createDayChange([{ kind: 'delay', stopId: '3-2', minutes: 30 }]);
    const withDelay: StoredTrip = { ...saved.value, dayChanges: { [LAST_DAY]: [change] } };
    const { tripId } = withDelay;

    let reportFromFirestore: (storedTrip: StoredTrip | undefined) => void = () => undefined;
    let finishWriting: () => void = () => undefined;
    const liveRepository = {
      ...repository,
      subscribeToTrip: (_tripId: string, onChange: typeof reportFromFirestore) => {
        reportFromFirestore = onChange;
        return () => undefined;
      },
      removeDayChange: () =>
        new Promise<void>((resolve) => {
          finishWriting = resolve;
        }),
    };
    const queryClient = new QueryClient();
    queryClient.setQueryData(tripQueryKeys.detail(tripId), withDelay);
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <TripRepositoryProvider repository={liveRepository}>{children}</TripRepositoryProvider>
      </QueryClientProvider>
    );
    const { result } = renderHook(
      () => {
        useTripLiveUpdates(tripId);
        return useRemoveDayChange();
      },
      { wrapper },
    );
    const readDayChanges = () =>
      queryClient.getQueryData<StoredTrip>(tripQueryKeys.detail(tripId))?.dayChanges;

    act(() => {
      result.current.mutate({ tripId, date: LAST_DAY, changeId: change.changeId });
    });
    await vi.waitFor(() => {
      expect(readDayChanges()).toEqual({});
    });
    // A snapshot from before the removal arrives while it is being written.
    act(() => {
      reportFromFirestore(withDelay);
    });
    expect(readDayChanges()).toEqual({});
    await act(async () => {
      finishWriting();
      await Promise.resolve();
    });
    // Once saved, live updates are shown again.
    const elsewhere: StoredTrip = { ...withDelay, mealSelections: { '3-3': 'R10' } };
    await vi.waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
    });
    act(() => {
      reportFromFirestore(elsewhere);
    });
    expect(queryClient.getQueryData(tripQueryKeys.detail(tripId))).toEqual(elsewhere);
  });
});
