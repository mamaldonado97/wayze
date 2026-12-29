import { useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import type { AppDependencies } from './appDependencies';
import { AppProviders } from './AppProviders';
import { appRoutes } from './appRoutes';

// Browser and memory routers share this type.
type AppRouter = ReturnType<typeof createBrowserRouter>;

interface AppProps {
  readonly dependencies: AppDependencies;
  /** Tests pass a memory router; the real app uses the browser's URL. */
  readonly router?: AppRouter;
}

export function App({ dependencies, router }: AppProps) {
  const [appRouter] = useState(
    () => router ?? createBrowserRouter(appRoutes, { basename: import.meta.env.BASE_URL }),
  );
  return (
    <AppProviders dependencies={dependencies}>
      <RouterProvider router={appRouter} />
    </AppProviders>
  );
}
