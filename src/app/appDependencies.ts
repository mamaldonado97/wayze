import type { PlaceSearch } from '../domain/places';
import type { TripRepository } from '../domain/trip';
import { parseStoredTrip } from '../features/import';
import {
  createAccountServices,
  readFirebaseConfig,
  type AccountServices,
} from '../infrastructure/firebase';
import { createPlaceSearch } from '../infrastructure/places';
import {
  createImportDraftStore,
  createTripRepository,
  EasyTravelDatabase,
  type ImportDraftStore,
} from '../infrastructure/storage';

/** Everything the app reaches outside the browser tab. */
export interface AppDependencies {
  /** The trips kept on this device, used without an account. */
  readonly tripRepository: TripRepository;
  readonly importDraftStore: ImportDraftStore;
  /** Accounts (Firebase). Absent when `VITE_FIREBASE_*` is not configured: the app is device-only. */
  readonly accountServices: AccountServices | undefined;
  /** Address suggestions (Photon) and the bundled airport list, for the trip form. */
  readonly placeSearch: PlaceSearch;
}

export interface AppDependencyOverrides {
  readonly database?: EasyTravelDatabase;
  readonly accountServices?: AccountServices | undefined;
  readonly placeSearch?: PlaceSearch;
}

function createAccounts(): AccountServices | undefined {
  const firebaseConfig = readFirebaseConfig(import.meta.env);
  return firebaseConfig === undefined ? undefined : createAccountServices(firebaseConfig);
}

/**
 * Wires the real implementations. The trip store validates each trip with
 * the import validator; tests override storage and accounts with fakes.
 */
export function createAppDependencies(overrides: AppDependencyOverrides = {}): AppDependencies {
  const database = overrides.database ?? new EasyTravelDatabase();
  return {
    tripRepository: createTripRepository({
      database,
      parseTrip: parseStoredTrip,
    }),
    importDraftStore: createImportDraftStore(database),
    accountServices: 'accountServices' in overrides ? overrides.accountServices : createAccounts(),
    placeSearch: overrides.placeSearch ?? createPlaceSearch(),
  };
}
