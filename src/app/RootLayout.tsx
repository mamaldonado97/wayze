import { Outlet, ScrollRestoration } from 'react-router';

/**
 * Wraps every screen. Each new screen opens at the top, and going back
 * returns to where the previous one was left (React Router keeps the positions).
 */
export function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}
