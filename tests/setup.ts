import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// A fixed device clock: the Lisbon fixtures then match it, and no screen shows the time zone notice.
process.env.TZ = 'UTC';

// jsdom has no layout: React Router's scroll restoration calls this on every navigation.
window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
});
