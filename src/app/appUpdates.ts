import type { registerSW } from 'virtual:pwa-register';

/** Not more often than this, however many times the app comes back to the front. */
export const MINIMUM_CHECK_GAP_MILLISECONDS = 60_000;
/** While it stays in the front. */
export const CHECK_INTERVAL_MILLISECONDS = 10 * 60_000;

/** Whether a new version is ready to use, for {@link UpdateNotice}. */
export interface AppUpdates {
  readonly subscribe: (listener: () => void) => () => void;
  /** Whether to offer it: there is one, and it was not put off. */
  readonly isOffered: () => boolean;
  /** «Ahora no»: not offered again until the app is opened again. */
  readonly postpone: () => void;
  /** Starts using it, which reloads the app. */
  readonly apply: () => void;
}

/**
 * Asks the server for a new version when the app comes back to the front, when
 * the connection returns and now and then: an installed app can stay open for
 * days, and the browser only looks by itself when it is opened.
 */
function checkWhileOpen(registration: ServiceWorkerRegistration): void {
  let lastCheck = Number.NEGATIVE_INFINITY;
  const checkIfVisible = () => {
    const now = Date.now();
    const isTooSoon = now - lastCheck < MINIMUM_CHECK_GAP_MILLISECONDS;
    if (document.visibilityState !== 'visible' || isTooSoon) {
      return;
    }
    lastCheck = now;
    // Without a connection it fails, and waits for the next time.
    registration.update().catch(() => undefined);
  };
  document.addEventListener('visibilitychange', checkIfVisible);
  window.addEventListener('online', checkIfVisible);
  window.setInterval(checkIfVisible, CHECK_INTERVAL_MILLISECONDS);
}

interface AppUpdatesDependencies {
  /** `registerSW`, which only exists in the app built by Vite. */
  readonly register: typeof registerSW;
  readonly reload: () => void;
}

/**
 * Registers the service worker, which keeps the app shell, fonts and viewed map
 * tiles for offline use. A new version is downloaded in the background and then
 * waits: the app never reloads by itself, as something could be half written.
 */
export function startAppUpdates({ register, reload }: AppUpdatesDependencies): AppUpdates {
  const listeners = new Set<() => void>();
  let registration: ServiceWorkerRegistration | undefined;
  let isOffered = false;

  function setOffered(value: boolean) {
    isOffered = value;
    listeners.forEach((listener) => {
      listener();
    });
  }

  const activateWaitingVersion = register({
    immediate: true,
    onNeedRefresh: () => {
      setOffered(true);
    },
    // Updating in one tab must not reload the others; `apply` reloads its own.
    onNeedReload: () => undefined,
    onRegisteredSW: (_scriptUrl, registered) => {
      registration = registered;
      if (registered !== undefined) {
        checkWhileOpen(registered);
      }
    },
  });

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isOffered: () => isOffered,
    postpone: () => {
      setOffered(false);
    },
    apply: () => {
      if (!registration?.waiting) {
        // Another tab already made the change: this one only has to load it.
        reload();
        return;
      }
      navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
      void activateWaitingVersion();
    },
  };
}
