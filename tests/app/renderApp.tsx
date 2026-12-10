import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { App, appRoutes, createAppDependencies } from '../../src/app';
import type { PlaceSearch } from '../../src/domain/places';
import type { AccountServices } from '../../src/infrastructure/firebase';
import { EasyTravelDatabase } from '../../src/infrastructure/storage';
import { createFakePlaceSearch } from '../fakes/fakePlaceSearch';

export function createTestDatabase(): EasyTravelDatabase {
  return new EasyTravelDatabase(`test-${crypto.randomUUID()}`);
}

interface RenderAppOptions {
  readonly database?: EasyTravelDatabase;
  /** v2 accounts; without them the app runs without the welcome screen, as when Firebase is not set up. */
  readonly accountServices?: AccountServices;
  /** Address and airport suggestions; by default a fake that never reaches the network. */
  readonly placeSearch?: PlaceSearch;
}

/** Renders the whole app at `initialPath`, on its own empty (or given) IndexedDB. */
export function renderApp(initialPath: string, options: RenderAppOptions = {}) {
  const database = options.database ?? createTestDatabase();
  const dependencies = createAppDependencies({
    database,
    accountServices: options.accountServices,
    placeSearch: options.placeSearch ?? createFakePlaceSearch().placeSearch,
  });
  const router = createMemoryRouter(appRoutes, { initialEntries: [initialPath] });
  render(<App dependencies={dependencies} router={router} />);
  return { router, dependencies, database };
}
