import { Suspense } from 'react';
import { Outlet, ScrollRestoration, useMatch } from 'react-router';
import { AccountGate } from '../features/account';
import { ROUTE_PATTERNS } from '../shared/lib';
import { LoadingState } from '../shared/ui';

/**
 * Wraps every screen. Each new screen opens at the top, and going back
 * returns to where the previous one was left (React Router keeps the positions).
 * Some screens are downloaded when first opened. The welcome screen comes
 * before all of them except a share link, which has its own way to sign in.
 */
export function RootLayout() {
  const isShareLink = useMatch(ROUTE_PATTERNS.joinTrip) !== null;
  const screen = (
    <Suspense fallback={<LoadingState />}>
      <Outlet />
    </Suspense>
  );
  return (
    <>
      <ScrollRestoration />
      {isShareLink ? screen : <AccountGate>{screen}</AccountGate>}
    </>
  );
}
