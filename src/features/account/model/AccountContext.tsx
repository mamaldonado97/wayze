import {
  createContext,
  use,
  useCallback,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type {
  AccountServices,
  AccountState,
  SignInFailure,
} from '../../../infrastructure/firebase';
import type { Result } from '../../../shared/lib';

const DEVICE_ONLY_STORAGE_KEY = 'easytravel.accountChoice';
const DEVICE_ONLY_CHOICE = 'deviceOnly';

interface AccountContextValue {
  readonly services: AccountServices | undefined;
  readonly hasChosenDeviceOnly: boolean;
  readonly setHasChosenDeviceOnly: (hasChosen: boolean) => void;
}

const AccountContext = createContext<AccountContextValue | undefined>(undefined);

function readDeviceOnlyChoice(): boolean {
  return localStorage.getItem(DEVICE_ONLY_STORAGE_KEY) === DEVICE_ONLY_CHOICE;
}

interface AccountProviderProps {
  /** `undefined` when Firebase is not configured: the app is device-only and asks nothing. */
  readonly services: AccountServices | undefined;
  readonly children: ReactNode;
}

export function AccountProvider({ services, children }: AccountProviderProps) {
  const [hasChosenDeviceOnly, setChoice] = useState(readDeviceOnlyChoice);
  const setHasChosenDeviceOnly = useCallback((hasChosen: boolean) => {
    if (hasChosen) {
      localStorage.setItem(DEVICE_ONLY_STORAGE_KEY, DEVICE_ONLY_CHOICE);
    } else {
      localStorage.removeItem(DEVICE_ONLY_STORAGE_KEY);
    }
    setChoice(hasChosen);
  }, []);
  return (
    <AccountContext value={{ services, hasChosenDeviceOnly, setHasChosenDeviceOnly }}>
      {children}
    </AccountContext>
  );
}

function useAccountContext(): AccountContextValue {
  const context = use(AccountContext);
  if (context === undefined) {
    throw new Error('useAccount must be used inside an AccountProvider');
  }
  return context;
}

const SIGNED_OUT: AccountState = { status: 'signedOut' };
const UNAVAILABLE: Result<void, SignInFailure> = { ok: false, error: 'unavailable' };
const noSubscription = () => () => undefined;

/** The current account and what can be done with it. */
export function useAccount() {
  const { services, hasChosenDeviceOnly, setHasChosenDeviceOnly } = useAccountContext();
  const session = services?.session;
  const subscribe = useCallback(
    (listener: () => void) =>
      session === undefined ? noSubscription() : session.subscribe(listener),
    [session],
  );
  const state = useSyncExternalStore(
    subscribe,
    () => session?.getState() ?? SIGNED_OUT,
    () => SIGNED_OUT,
  );
  const signInWithIdToken = useCallback(
    (idToken: string) => session?.signInWithGoogleIdToken(idToken) ?? Promise.resolve(UNAVAILABLE),
    [session],
  );
  const signInWithGooglePage = useCallback(
    () => session?.signInWithGooglePage() ?? Promise.resolve(UNAVAILABLE),
    [session],
  );
  return {
    /** Accounts exist in this build (Firebase is configured). */
    isAvailable: services !== undefined,
    state,
    hasChosenDeviceOnly,
    createAccountPicker: services?.createAccountPicker,
    signInWithIdToken,
    signInWithGooglePage,
    continueWithoutAccount: () => {
      setHasChosenDeviceOnly(true);
    },
    /** Leaves the device-only mode, which brings back the welcome screen to sign in. */
    chooseToSignIn: () => {
      setHasChosenDeviceOnly(false);
    },
    /** Whether signing out now would lose changes that have not reached the account yet. */
    hasUnsentChanges: () => services?.hasUnsentChanges() ?? Promise.resolve(false),
    signOut: async () => {
      await session?.signOut();
      setHasChosenDeviceOnly(false);
    },
  };
}
