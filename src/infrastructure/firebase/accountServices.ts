import { initializeApp } from 'firebase/app';
import type { Trip, TripRepository, TripSharing } from '../../domain/trip';
import type { AccountSession, AccountUser } from './accountSession';
import type { ErasableAccountTripStore } from './accountTripStore';
import { createFirebaseAccountSession } from './firebaseAccountSession';
import { resolveAuthDomain, type FirebaseConfig } from './firebaseConfig';
import { createGoogleAccountPicker, type GoogleAccountPicker } from './googleAccountPicker';

export interface AccountTripRepositoryRequest {
  readonly user: AccountUser;
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  /** A change already shown on screen that the account refused. */
  readonly onWriteError?: (error: unknown) => void;
}

/** Where the account's trips are. */
export interface AccountTripStore {
  /** The signed-in user's trips, kept on this device too so they open offline. */
  readonly createTripRepository: (request: AccountTripRepositoryRequest) => TripRepository;
  readonly createTripSharing: (user: AccountUser) => TripSharing;
}

/** Everything the app needs for accounts, built from the Firebase settings. */
export interface AccountServices {
  /** Signing out also erases the account's trips from this device. */
  readonly session: AccountSession;
  /**
   * Whether some changes have still not reached the account, after giving them
   * a moment to do so: signing out now would lose them.
   */
  readonly hasUnsentChanges: () => Promise<boolean>;
  /** Absent without `VITE_FIREBASE_GOOGLE_CLIENT_ID`: then only the Google page sign-in is offered. */
  readonly createAccountPicker:
    ((onIdToken: (idToken: string) => void) => GoogleAccountPicker) | undefined;
  /** Downloaded on the first call, as only signed-in users need it; the same one after that. */
  readonly loadTripStore: () => Promise<AccountTripStore>;
}

function withLocalDataErasedOnSignOut(
  session: AccountSession,
  eraseLocalData: () => Promise<void>,
): AccountSession {
  return {
    getState: () => session.getState(),
    subscribe: (listener) => session.subscribe(listener),
    signInWithGoogleIdToken: (idToken) => session.signInWithGoogleIdToken(idToken),
    signInWithGooglePage: () => session.signInWithGooglePage(),
    signOut: async () => {
      await eraseLocalData();
      await session.signOut();
    },
  };
}

export function createAccountServices(config: FirebaseConfig): AccountServices {
  const app = initializeApp({
    apiKey: config.apiKey,
    authDomain: resolveAuthDomain(config.authDomain, window.location.host),
    projectId: config.projectId,
    appId: config.appId,
  });
  let loading: Promise<AccountTripStore> | undefined;
  let tripStore: ErasableAccountTripStore | undefined;
  const { googleClientId } = config;
  return {
    session: withLocalDataErasedOnSignOut(createFirebaseAccountSession(app), async () => {
      await tripStore?.erase();
    }),
    hasUnsentChanges: async () => (await tripStore?.hasUnsentWrites()) ?? false,
    createAccountPicker:
      googleClientId === undefined
        ? undefined
        : (onIdToken) => createGoogleAccountPicker({ clientId: googleClientId, onIdToken }),
    loadTripStore: () => {
      loading ??= import('./accountTripStore').then(({ createAccountTripStore }) => {
        tripStore = createAccountTripStore(app);
        return tripStore;
      });
      return loading;
    },
  };
}
