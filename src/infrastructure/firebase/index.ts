// Public API of infrastructure/firebase. Other modules may only import from this file.
export type { AccountSession, AccountState, AccountUser, SignInFailure } from './accountSession';
export { readFirebaseConfig, resolveAuthDomain, type FirebaseConfig } from './firebaseConfig';
export {
  createGoogleAccountPicker,
  type GoogleAccountPicker,
  type GoogleAccountPickerConfig,
} from './googleAccountPicker';
export { createAccountServices, type AccountServices } from './accountServices';
export { isInstalledIosApp } from './firebaseAccountSession';
export type { AccountTripRepositoryRequest, AccountTripStore } from './accountServices';
export {
  createCloudTripRepository,
  type CloudTripRepositoryDependencies,
} from './cloudTripRepository';
export { createCloudTripSharing, type CloudTripSharingDependencies } from './cloudTripSharing';
