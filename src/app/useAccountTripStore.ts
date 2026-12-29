import { useEffect, useState } from 'react';
import type { AccountServices, AccountTripStore } from '../infrastructure/firebase';

type AccountTripStoreState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  /** Without a store, trips are the ones on this device. */
  | { readonly status: 'ready'; readonly store: AccountTripStore | undefined };

interface AccountTripStoreRequest {
  readonly accountServices: AccountServices | undefined;
  /** Someone is signed in. */
  readonly isNeeded: boolean;
}

const LOADING: AccountTripStoreState = { status: 'loading' };
const FAILED: AccountTripStoreState = { status: 'failed' };
const DEVICE_ONLY: AccountTripStoreState = { status: 'ready', store: undefined };

/** The account's trip store, downloaded the first time someone is signed in. */
export function useAccountTripStore({
  accountServices,
  isNeeded,
}: AccountTripStoreRequest): AccountTripStoreState {
  const [state, setState] = useState(LOADING);
  const neededServices = isNeeded ? accountServices : undefined;

  useEffect(() => {
    neededServices?.loadTripStore().then(
      (store) => {
        setState({ status: 'ready', store });
      },
      (error: unknown) => {
        console.error('The account trips could not be loaded', error);
        setState(FAILED);
      },
    );
  }, [neededServices]);

  return neededServices === undefined ? DEVICE_ONLY : state;
}
