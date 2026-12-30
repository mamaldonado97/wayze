import type { FirebaseApp } from 'firebase/app';
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import type { AccountTripStore } from './accountServices';
import { createCloudTripRepository } from './cloudTripRepository';
import { createCloudTripSharing } from './cloudTripSharing';

// Long enough to send what is queued on a normal connection, short enough to wait for.
const UNSENT_CHANGES_WAIT_MILLISECONDS = 4000;
// Beyond it Firestore drops what was used longest ago. Its default (40 MB) could drop a
// ticket that has to open without a connection.
const DEVICE_COPY_BYTES = 200 * 1024 * 1024;

/** The store, with what signing out needs from it. */
export interface ErasableAccountTripStore extends AccountTripStore {
  readonly hasUnsentWrites: () => Promise<boolean>;
  readonly erase: () => Promise<void>;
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
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
          cacheSizeBytes: DEVICE_COPY_BYTES,
        }),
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

/**
 * The account's trips in Firestore. Firestore is the largest library of the
 * app, so this module is only imported on demand, once someone is signed in.
 */
export function createAccountTripStore(app: FirebaseApp): ErasableAccountTripStore {
  const firestore = createFirestoreHolder(app);
  return {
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
    hasUnsentWrites: firestore.hasUnsentWrites,
    erase: firestore.erase,
  };
}
