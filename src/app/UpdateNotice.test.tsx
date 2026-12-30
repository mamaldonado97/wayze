import { act, fireEvent, render, screen } from '@testing-library/react';
import type { registerSW } from 'virtual:pwa-register';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MINIMUM_CHECK_GAP_MILLISECONDS, startAppUpdates } from './appUpdates';
import { UpdateNotice } from './UpdateNotice';

const NOTICE = 'Hay una versión nueva de Wayze.';
const activateWaiting = vi.fn(() => Promise.resolve());
const reload = vi.fn();
const register = vi.fn<typeof registerSW>();
let serviceWorker: EventTarget;

/** Starts the app with a registered service worker; `publish` is a new version ready to use. */
function renderNotice(waiting: object | null = {}) {
  register.mockReturnValue(activateWaiting);
  const update = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  render(<UpdateNotice appUpdates={startAppUpdates({ register, reload })} />);
  const options = register.mock.lastCall?.[0];
  options?.onRegisteredSW?.('/sw.js', {
    waiting,
    update,
  } as unknown as ServiceWorkerRegistration);
  return {
    update,
    publish: () => {
      act(() => {
        options?.onNeedRefresh?.();
      });
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  serviceWorker = new EventTarget();
  Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

it('offers a new version and reloads only once it is in use', () => {
  const { publish } = renderNotice();
  expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  publish();
  expect(screen.getByText(NOTICE)).toBeInTheDocument();
  expect(reload).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
  expect(activateWaiting).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();
  serviceWorker.dispatchEvent(new Event('controllerchange'));
  expect(reload).toHaveBeenCalledTimes(1);
});

it('can be put off, without reloading', () => {
  const { publish } = renderNotice();
  publish();
  fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
  expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  expect(reload).not.toHaveBeenCalled();
});

it('just reloads when another tab already changed the version', () => {
  const { publish } = renderNotice(null);
  publish();
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
  expect(reload).toHaveBeenCalledTimes(1);
});

it('looks for one on coming back to the app, but not again a moment later', () => {
  const { update } = renderNotice();
  document.dispatchEvent(new Event('visibilitychange'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(update).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(MINIMUM_CHECK_GAP_MILLISECONDS);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(update).toHaveBeenCalledTimes(2);
});
