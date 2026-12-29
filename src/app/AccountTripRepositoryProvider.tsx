import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { TripRepository } from '../domain/trip';
import { useAccount } from '../features/account';
import { parseStoredTrip } from '../features/import';
import { TripSharingProvider } from '../features/sharing';
import { REPORTS_SAVE_FAILURE, TripRepositoryProvider, tripQueryKeys } from '../features/trips';
import type { AccountServices } from '../infrastructure/firebase';
import { es } from '../shared/i18n';
import { Toast } from '../shared/ui';

/**
 * Data lives on the device, so queries must run offline too: TanStack Query
 * would otherwise pause them until the network comes back. `onSaveFailure`
 * hears about the changes shown before saving them that then failed to save.
 */
function createQueryClient(onSaveFailure: () => void): QueryClient {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (...[, , , mutation]) => {
        if (mutation.meta?.reportsSaveFailure === REPORTS_SAVE_FAILURE.reportsSaveFailure) {
          onSaveFailure();
        }
      },
    }),
    defaultOptions: {
      queries: { networkMode: 'always', retry: 1, staleTime: Number.POSITIVE_INFINITY },
      mutations: { networkMode: 'always' },
    },
  });
}

interface AccountTripRepositoryProviderProps {
  readonly accountServices: AccountServices | undefined;
  /** The trips kept only on this device: the store without an account. */
  readonly deviceRepository: TripRepository;
  readonly children: ReactNode;
}

const DEVICE_ONLY_KEY = 'deviceOnly';

const parseTrip = parseStoredTrip;

/**
 * Signed in, trips live in the account (each account sees only its own and
 * those shared with it); otherwise on this device. Each account, and the
 * device without one, gets its own query cache, so one never shows another's
 * trips, not even for a moment after switching.
 */
export function AccountTripRepositoryProvider({
  accountServices,
  deviceRepository,
  children,
}: AccountTripRepositoryProviderProps) {
  const { state } = useAccount();
  const user = state.status === 'signedIn' ? state.user : undefined;
  // The session hands out a new user object only when the person signs in or out.
  const accountKey = user?.uid ?? DEVICE_ONLY_KEY;
  // Kept with its account, so a late failure is not told to whoever signs in next.
  const [failedAccountKey, setFailedAccountKey] = useState<string>();
  const dismissFailure = useCallback(() => {
    setFailedAccountKey(undefined);
  }, []);
  const { accountRepository, sharing, queryClient } = useMemo(() => {
    const reportSaveFailure = () => {
      setFailedAccountKey(accountKey);
    };
    const newQueryClient = createQueryClient(reportSaveFailure);
    return {
      accountRepository:
        user === undefined || accountServices === undefined
          ? undefined
          : accountServices.createTripRepository({
              user,
              parseTrip,
              onWriteError: () => {
                reportSaveFailure();
                // Firestore has already taken the change back: show the trips as they are.
                void newQueryClient.invalidateQueries({ queryKey: tripQueryKeys.all });
              },
            }),
      sharing:
        user === undefined || accountServices === undefined
          ? undefined
          : accountServices.createTripSharing(user),
      queryClient: newQueryClient,
    };
  }, [accountServices, user, accountKey]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Remounted per account: query hooks keep the client they started with. */}
      <TripRepositoryProvider
        key={accountKey}
        repository={accountRepository ?? deviceRepository}
        deviceRepository={accountRepository === undefined ? undefined : deviceRepository}
      >
        <TripSharingProvider sharing={sharing}>{children}</TripSharingProvider>
      </TripRepositoryProvider>
      {failedAccountKey === accountKey && (
        <Toast
          message={es.common.changeNotSaved}
          actionLabel={es.common.understood}
          onAction={dismissFailure}
        />
      )}
    </QueryClientProvider>
  );
}
