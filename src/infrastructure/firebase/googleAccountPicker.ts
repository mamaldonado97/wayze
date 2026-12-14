import { z } from 'zod';

const GOOGLE_IDENTITY_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
/** Google's button has a fixed width: as wide as this, or as the room it is given if narrower. */
const BUTTON_WIDTH_PIXELS = 320;

/**
 * Google Identity Services' account picker. With FedCM, Chrome on Android
 * shows the Google accounts already on the device in a native sheet, so the
 * user signs in with a tap instead of typing on a Google page.
 */
export interface GoogleAccountPicker {
  /** Renders Google's own "Sign in with Google" button inside `container`. */
  renderButton(container: HTMLElement): Promise<boolean>;
  /** Offers the device's accounts straight away (One Tap); quietly does nothing if Google declines. */
  promptOneTap(): Promise<boolean>;
}

const credentialResponseSchema = z.object({ credential: z.string() });

interface IdentityApi {
  initialize(config: Record<string, unknown>): void;
  renderButton(container: HTMLElement, options: Record<string, unknown>): void;
  prompt(): void;
}

function findIdentityApi(): IdentityApi | undefined {
  const google: unknown = Reflect.get(window, 'google');
  const accounts: unknown =
    typeof google === 'object' && google !== null ? Reflect.get(google, 'accounts') : undefined;
  const identity: unknown =
    typeof accounts === 'object' && accounts !== null ? Reflect.get(accounts, 'id') : undefined;
  const hasMethods =
    typeof identity === 'object' &&
    identity !== null &&
    typeof Reflect.get(identity, 'initialize') === 'function' &&
    typeof Reflect.get(identity, 'renderButton') === 'function';
  return hasMethods ? (identity as IdentityApi) : undefined;
}

let scriptLoading: Promise<IdentityApi | undefined> | undefined;

function loadIdentityApi(): Promise<IdentityApi | undefined> {
  const loaded = findIdentityApi();
  if (loaded !== undefined) {
    return Promise.resolve(loaded);
  }
  scriptLoading ??= new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = GOOGLE_IDENTITY_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      resolve(findIdentityApi());
    };
    script.onerror = () => {
      scriptLoading = undefined;
      resolve(undefined);
    };
    document.head.append(script);
  });
  return scriptLoading;
}

export interface GoogleAccountPickerConfig {
  readonly clientId: string;
  /** Receives the Google ID token of the chosen account. */
  readonly onIdToken: (idToken: string) => void;
}

// Google Identity Services must be initialized once per page. Pickers created
// later (a screen shown again) only take over who receives the ID token.
let initializedClientId: string | undefined;
let deliverIdToken: ((idToken: string) => void) | undefined;

function initializeOnce(api: IdentityApi, clientId: string): void {
  if (initializedClientId === clientId) {
    return;
  }
  api.initialize({
    client_id: clientId,
    callback: (response: unknown) => {
      const parsed = credentialResponseSchema.safeParse(response);
      if (parsed.success) {
        deliverIdToken?.(parsed.data.credential);
      }
    },
    // FedCM lets the browser show the device's accounts natively (Chrome, Android).
    use_fedcm_for_prompt: true,
    use_fedcm_for_button: true,
    itp_support: true,
    // Signing in is always the user's tap; Google never picks an account on its own.
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  initializedClientId = clientId;
}

function getButtonWidth(container: HTMLElement): number {
  // The container itself stays hidden until the button is drawn, so its parent gives the room.
  const availableWidth = container.parentElement?.clientWidth ?? 0;
  return availableWidth > 0 ? Math.min(BUTTON_WIDTH_PIXELS, availableWidth) : BUTTON_WIDTH_PIXELS;
}

export function createGoogleAccountPicker(config: GoogleAccountPickerConfig): GoogleAccountPicker {
  async function getInitializedApi(): Promise<IdentityApi | undefined> {
    const api = await loadIdentityApi();
    if (api !== undefined) {
      initializeOnce(api, config.clientId);
      deliverIdToken = config.onIdToken;
    }
    return api;
  }

  return {
    renderButton: async (container) => {
      const api = await getInitializedApi();
      if (api === undefined) {
        return false;
      }
      api.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        locale: 'es',
        width: getButtonWidth(container),
      });
      return true;
    },
    promptOneTap: async () => {
      const api = await getInitializedApi();
      api?.prompt();
      return api !== undefined;
    },
  };
}
