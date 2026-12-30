import { useMemo } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router';
import { adjustTripItinerary } from '../../../domain/replanning';
import { countPendingReservations, getFocusDate, type StoredTrip } from '../../../domain/trip';
import { useNow, useOnlineStatus } from '../../../shared/hooks';
import { es, formatTimestamp } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import {
  BottomNav,
  ButtonLink,
  ErrorState,
  LoadingState,
  OfflineBanner,
  WayziStatus,
  type BottomNavItem,
} from '../../../shared/ui';
import { useTripLiveUpdates } from '../model/accountTripQueries';
import { useTicketsReadyOffline } from '../model/ticketQueries';
import { useStoredTrip } from '../model/tripQueries';
import type { CurrentTrip, TripOutletContext } from '../model/useCurrentTrip';
import styles from './trips.module.css';

/** The trip with the days as they will really go, computed once per change of the stored trip. */
function buildCurrentTrip(storedTrip: StoredTrip): CurrentTrip {
  return {
    ...storedTrip,
    plannedTrip: storedTrip.trip,
    trip: adjustTripItinerary(storedTrip.trip, storedTrip),
  };
}

const DATE_SEGMENT = /\/(?:dia|mapa)\/(\d{4}-\d{2}-\d{2})$/;

/**
 * Loads the trip of `/viaje/:tripId/…` once, shows the bottom navigation and
 * the offline banner, and hands the trip to the nested screen.
 */
export function TripLayout() {
  const { tripId = '' } = useParams();
  const { pathname } = useLocation();
  const now = useNow();
  const isOnline = useOnlineStatus();
  const tripQuery = useStoredTrip(tripId);
  useTripLiveUpdates(tripId);
  useTicketsReadyOffline(tripId, tripQuery.data?.storage);
  const currentTrip = useMemo(
    () => (tripQuery.data ? buildCurrentTrip(tripQuery.data) : undefined),
    [tripQuery.data],
  );

  if (tripQuery.isPending) {
    return <LoadingState />;
  }
  if (tripQuery.isError) {
    return <ErrorState onRetry={() => void tripQuery.refetch()} />;
  }
  const storedTrip = tripQuery.data;
  if (storedTrip === null || currentTrip === undefined) {
    return (
      <main>
        <WayziStatus title={es.common.tripNotFoundTitle} message={es.common.tripNotFound}>
          <ButtonLink to={routes.home()} variant="secondary">
            {es.common.goHome}
          </ButtonLink>
        </WayziStatus>
      </main>
    );
  }

  const { trip } = storedTrip;
  const viewedDate = DATE_SEGMENT.exec(pathname)?.[1] ?? getFocusDate(trip, now);
  if (pathname.replace(/\/$/, '') === routes.trip(tripId)) {
    return <Navigate to={routes.day(tripId, viewedDate)} replace />;
  }
  const pendingReservationCount = countPendingReservations(trip, storedTrip.bookings);
  const navItems: BottomNavItem[] = [
    {
      to: routes.day(tripId, viewedDate),
      label: es.nav.day,
      iconName: 'calendar',
      isActive: ['/dia/', '/lugar/', '/comida/'].some((segment) => pathname.includes(segment)),
    },
    {
      to: routes.map(tripId, viewedDate),
      label: es.nav.map,
      iconName: 'map',
      isActive: pathname.includes('/mapa/'),
    },
    {
      to: routes.reservations(tripId),
      label: es.nav.reservations,
      iconName: 'ticket',
      badge: {
        count: pendingReservationCount,
        accessibleLabel: es.reservations.navLabel(pendingReservationCount),
      },
    },
    { to: routes.summary(tripId), label: es.nav.summary, iconName: 'summary' },
  ];
  const outletContext: TripOutletContext = { currentTrip };

  return (
    <div className={styles.tripLayout}>
      {!isOnline && <OfflineBanner savedAtText={formatTimestamp(storedTrip.savedAt)} />}
      <main className={styles.tripContent}>
        <Outlet context={outletContext} />
      </main>
      <BottomNav label={es.nav.label} items={navItems} />
    </div>
  );
}
