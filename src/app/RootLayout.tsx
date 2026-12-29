import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { LoadingState } from '../shared/ui';

/**
 * Wraps every screen. Each new screen opens at the top, and going back
 * returns to where the previous one was left (React Router keeps the positions).
 * Some screens are downloaded when first opened.
 */
export function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Suspense fallback={<LoadingState />}>
        <Outlet />
      </Suspense>
    </>
  );
}
