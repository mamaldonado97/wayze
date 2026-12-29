import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import type { Trip, TripRepository, TripSharing } from '../../domain/trip';
import type { AccountSession, AccountUser } from './accountSession';
import { createCloudTripRepository } from './cloudTripRepository';
import { createCloudTripSharing } from './cloudTripSharing';
import { createFirebaseAccountSession } from './firebaseAccountSession';
import { resolveAuthDomain, type FirebaseConfig } from './firebaseConfig';
import { createGoogleAccountPicker, type GoogleAccountPicker } from './googleAccountPicker';

// Long enough to send what is queued on a normal connection, short enough to wait for.
const UNSENT_CHANGES_WAIT_MILLISECONDS = 4000;

export interface AccountTripRepositoryRequest {
  readonly user: AccountUser;
  readonly parseTrip: (sourceText: string) => Trip | undefined;
  /** A change already shown on screen that the account refused. */
  readonly onWriteError?: (error: unknown) => void;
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
  /** The signed-in user's trips, kept on this device too so they open offline. */
  readonly createTripRepository: (request: AccountTripRepositoryRequest) => TripRepository;
  readonly createTripSharing: (user: AccountUser) => TripSharing;
}

/**
 * Firestore with a copy of the data in IndexedDB, shared by all open tabs.
 * Created on first use and again after a sign-out, which terminates it.
 */
function createFirestoreHolder(app: FirebaseApp) {
  let firestore: Firestore | undefined;
  return {
    get: (): Firestore => {
      firestore ??= initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
      return firestore;
    },
    hasUnsentWrites: async (): Promise<boolean> => {
      if (firestore === undefined) {
        return false;
      }
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<boolean>((resolve) => {
        timeoutId = setTimeout(() => {
          resolve(true);
        }, UNSENT_CHANGES_WAIT_MILLISECONDS);
      });
      const sent = waitForPendingWrites(firestore).then(
        () => false,
        () => true,
      );
      try {
        return await Promise.race([sent, timeout]);
      } finally {
        clearTimeout(timeoutId);
      }
    },
    erase: async (): Promise<void> => {
      if (firestore === undefined) {
        return;
      }
      const current = firestore;
      firestore = undefined;
      await terminate(current);
      // Another tab may still hold the cache open; it is then erased on its own sign-out.
      await clearIndexedDbPersistence(current).catch(() => undefined);
    },
  };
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
  const firestore = createFirestoreHolder(app);
  const { googleClientId } = config;
  return {
    session: withLocalDataErasedOnSignOut(createFirebaseAccountSession(app), firestore.erase),
    hasUnsentChanges: firestore.hasUnsentWrites,
    createAccountPicker:
      googleClientId === undefined
        ? undefined
        : (onIdToken) => createGoogleAccountPicker({ clientId: googleClientId, onIdToken }),
    createTripRepository: ({ user, parseTrip, onWriteError }) =>
      createCloudTripRepository({
        firestore: firestore.get(),
        user,
        parseTrip,
        onWriteError: (error: unknown) => {
          console.error('A change could not be saved in the account', error);
          onWriteError?.(error);
        },
      }),
    createTripSharing: (user) => createCloudTripSharing({ firestore: firestore.get(), user }),
  };
}
