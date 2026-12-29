import type {
  AccountServices,
  AccountSession,
  AccountState,
  AccountUser,
  GoogleAccountPicker,
  SignInFailure,
} from '../../src/infrastructure/firebase';
import { fail, succeed, type Result } from '../../src/shared/lib';
import { FakeCloud } from './fakeCloud';

export const ANA: AccountUser = {
  uid: 'uid-ana',
  email: 'ana@example.com',
  displayName: 'Ana García',
  photoUrl: undefined,
};

export const LUIS: AccountUser = {
  uid: 'uid-luis',
  email: 'luis@example.com',
  displayName: 'Luis Pérez',
  photoUrl: undefined,
};

/** An account session kept in memory, driven by the test. */
export class FakeAccountSession implements AccountSession {
  private state: AccountState;
  private readonly listeners = new Set<() => void>();
  pageSignInResult: Result<void, SignInFailure> = succeed(undefined);
  receivedIdTokens: string[] = [];
  pageSignInCalls = 0;

  constructor(initialState: AccountState = { status: 'signedOut' }) {
    this.state = initialState;
  }

  getState() {
    return this.state;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setState(state: AccountState) {
    this.state = state;
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  signInWithGoogleIdToken(idToken: string) {
    this.receivedIdTokens.push(idToken);
    this.setState({ status: 'signedIn', user: ANA });
    return Promise.resolve(succeed(undefined));
  }

  signInWithGooglePage() {
    this.pageSignInCalls += 1;
    if (this.pageSignInResult.ok) {
      this.setState({ status: 'signedIn', user: ANA });
    }
    return Promise.resolve(this.pageSignInResult);
  }

  signOut() {
    this.setState({ status: 'signedOut' });
    return Promise.resolve();
  }
}

/** Stands in for Google's button: a plain button that "chooses" the device's account. */
export class FakeAccountPicker implements GoogleAccountPicker {
  oneTapPrompts = 0;
  isAvailable = true;

  private readonly onIdToken: (idToken: string) => void;

  constructor(onIdToken: (idToken: string) => void) {
    this.onIdToken = onIdToken;
  }

  renderButton(container: HTMLElement) {
    if (!this.isAvailable) {
      return Promise.resolve(false);
    }
    const button = document.createElement('button');
    button.textContent = 'Continuar como Ana';
    button.addEventListener('click', () => {
      this.onIdToken('google-id-token-ana');
    });
    container.replaceChildren(button);
    return Promise.resolve(true);
  }

  promptOneTap() {
    this.oneTapPrompts += 1;
    return Promise.resolve(this.isAvailable);
  }
}

export function createFakeAccountServices(
  options: {
    session?: FakeAccountSession;
    /** Without it there is no device account picker, only the Google page sign-in. */
    withAccountPicker?: boolean;
    isPickerAvailable?: boolean;
    /** The account data every signed-in user reaches; a new empty one by default. */
    cloud?: FakeCloud;
  } = {},
) {
  const session = options.session ?? new FakeAccountSession();
  const cloud = options.cloud ?? new FakeCloud();
  const pickers: FakeAccountPicker[] = [];
  const services: AccountServices = {
    session,
    createAccountPicker:
      options.withAccountPicker === true
        ? (onIdToken) => {
            const picker = new FakeAccountPicker(onIdToken);
            picker.isAvailable = options.isPickerAvailable ?? true;
            pickers.push(picker);
            return picker;
          }
        : undefined,
    hasUnsentChanges: () => Promise.resolve(cloud.hasUnsentChanges),
    loadTripStore: () =>
      Promise.resolve({
        createTripRepository: ({ user, parseTrip, onWriteError }) =>
          cloud.createRepository(user, parseTrip, onWriteError),
        createTripSharing: (user) => cloud.createSharing(user),
      }),
  };
  return { services, session, pickers, cloud };
}

export function failedSignIn(failure: SignInFailure): Result<void, SignInFailure> {
  return fail(failure);
}
