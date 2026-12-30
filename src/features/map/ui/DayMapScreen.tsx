import { lazy, Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { MAXIMUM_STOPS_PER_ROUTE_URL } from '../../../domain/routing';
import { getFocusDate } from '../../../domain/trip';
import { isTripDate } from '../../itinerary';
import { useCurrentTrip } from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es, formatLongDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import {
  ButtonLink,
  EmptyState,
  Icon,
  LoadingState,
  ScreenHeader,
  TabLinks,
} from '../../../shared/ui';
import { buildDayMapView, END_MARKER_ICONS, type DayMapView } from '../model/dayMapView';
import styles from './map.module.css';

// Leaflet is only downloaded when a map is actually shown.
const DayMap = lazy(() => import('./DayMap'));

/** The day's routes in Google Maps, what people open this screen for once they are out. */
function DayRoutes({ view }: { readonly view: DayMapView }) {
  if (view.routes.length === 0 && !view.isFullDayTooLong) {
    return null;
  }
  return (
    <section aria-labelledby="routes-title" className={styles.routes}>
      <h2 id="routes-title" className={styles.routesTitle}>
        {es.map.routesTitle}
      </h2>
      <div className={styles.routeList}>
        {view.routes.map((route) => (
          <div
            key={route.kind}
            className={`${styles.route ?? ''} ${route.kind === 'fullDay' ? (styles.routeFullDay ?? '') : ''}`}
          >
            <ButtonLink
              href={route.url}
              iconName="external"
              isFullWidth
              variant={route.kind === 'fullDay' ? 'secondary' : 'primary'}
            >
              {route.label}
            </ButtonLink>
            <p className={styles.note}>{route.description}</p>
          </div>
        ))}
      </div>
      {view.isFullDayTooLong && (
        <p className={styles.note}>{es.map.routeTooLong(MAXIMUM_STOPS_PER_ROUTE_URL)}</p>
      )}
    </section>
  );
}

/** The day on a map, its routes in Google Maps and the list of its stops. */
export function DayMapScreen() {
  const { tripId, trip, mealSelections } = useCurrentTrip();
  const { date = '' } = useParams();
  const now = useNow();
  if (!isTripDate(trip, date)) {
    return <Navigate to={routes.map(tripId, getFocusDate(trip, now))} replace />;
  }
  const view = buildDayMapView({ trip, tripId, date, selections: mealSelections });
  return (
    <div className={styles.screen}>
      <ScreenHeader
        title={es.map.title}
        subtitle={formatLongDate(date)}
        backTo={routes.day(tripId, date)}
      />
      <TabLinks label={es.day.tabsLabel} tabs={view.tabs} />
      {view.points.length === 0 ? (
        <EmptyState iconName="map" message={es.map.noLocations} />
      ) : (
        <>
          <Suspense fallback={<LoadingState />}>
            <DayMap points={view.points} />
          </Suspense>
          {view.legend.length > 0 && (
            <ul className={styles.legend} aria-label={es.map.legendLabel}>
              {view.legend.map((tone) => (
                <li key={tone}>
                  <span
                    className={`${styles.legendMark ?? ''} ${styles[`marker-${tone}`] ?? ''}`}
                    aria-hidden="true"
                  />
                  {es.map.legend[tone]}
                </li>
              ))}
            </ul>
          )}
          {view.unlocatedTitles.length > 0 && (
            <p className={styles.note}>{es.map.notLocated(view.unlocatedTitles)}</p>
          )}
          <DayRoutes view={view} />
          <ol className={styles.pointList} aria-label={es.map.stopListLabel}>
            {view.points.map((point) => (
              <li key={point.pointId} className={styles.pointItem}>
                <span
                  className={`${styles.pointNumber ?? ''} ${styles[`marker-${point.tone}`] ?? ''}`}
                  aria-hidden="true"
                >
                  {point.marker === 'stop' ? (
                    point.order
                  ) : (
                    <Icon name={END_MARKER_ICONS[point.marker]} size={15} />
                  )}
                </span>
                <span className={styles.pointTime}>{point.time}</span>
                <Link to={point.link}>{point.title}</Link>
              </li>
            ))}
          </ol>
          {view.routes.length > 0 && <p className={styles.note}>{es.map.mobileBrowserNote}</p>}
        </>
      )}
    </div>
  );
}
