import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ANA } from '../fakes/fakeAccount';

const waitForPendingWrites = vi.hoisted(() => vi.fn<() => Promise<void>>());

vi.mock('firebase/app', () => ({ initializeApp: () => ({ name: 'app' }) }));
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  initializeAuth: () => ({}),
  onAuthStateChanged: () => () => undefined,
  getRedirectResult: () => Promise.resolve(null),
}));
vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  initializeFirestore: () => ({}),
  persistentLocalCache: () => ({}),
  persistentMultipleTabManager: () => ({}),
  waitForPendingWrites,
}));

const { createAccountServices } = await import('../../src/infrastructure/firebase');

function createServices() {
  return createAccountServices({
    apiKey: 'key',
    authDomain: 'demo.firebaseapp.com',
    projectId: 'demo',
    appId: 'app',
    googleClientId: undefined,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('has nothing to send before the account data is used', async () => {
  expect(await createServices().hasUnsentChanges()).toBe(false);
});

it('waits for the queued changes to be sent', async () => {
  const services = createServices();
  const tripStore = await services.loadTripStore();
  tripStore.createTripRepository({ user: ANA, parseTrip: () => undefined });
  waitForPendingWrites.mockResolvedValue(undefined);
  expect(await services.hasUnsentChanges()).toBe(false);
});

it('says there are unsent changes when they do not go through in time', async () => {
  const services = createServices();
  const tripStore = await services.loadTripStore();
  tripStore.createTripRepository({ user: ANA, parseTrip: () => undefined });
  waitForPendingWrites.mockReturnValue(new Promise(() => undefined));
  const answer = services.hasUnsentChanges();
  await vi.runAllTimersAsync();
  expect(await answer).toBe(true);
});
