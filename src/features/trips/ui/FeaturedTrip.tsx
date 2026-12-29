import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { ButtonLink, Icon, WAYZI_IMAGE_PATH } from '../../../shared/ui';
import type { TripDeletionTarget } from '../model/tripCard';
import type { FeaturedTripView } from '../model/tripsView';
import styles from './FeaturedTrip.module.css';
import { TripOptionsMenu } from './TripOptionsMenu';

interface FeaturedTripProps {
  readonly trip: FeaturedTripView;
  readonly onDelete: (trip: TripDeletionTarget) => void;
}

/** The trip under way, with where to go next; or the nearest one, with what is left to book. */
export function FeaturedTrip({ trip, onDelete }: FeaturedTripProps) {
  return (
    <article className={styles.featured}>
      <div className={styles.landscape}>
        <img src={WAYZI_IMAGE_PATH} alt="" className={styles.mascot} />
      </div>
      <div className={styles.heading}>
        <p className={styles.state}>{trip.state}</p>
        <h2 className={styles.destination}>{trip.destination}</h2>
        <p className={styles.dates}>{trip.dates}</p>
        {trip.sharedNote !== undefined && <p className={styles.dates}>{trip.sharedNote}</p>}
      </div>
      <div className={styles.options}>
        <TripOptionsMenu trip={trip} onDelete={onDelete} />
      </div>
      <div className={styles.panel}>
        {trip.nextStop !== undefined && (
          <p className={styles.nextStop}>
            <span className={styles.time}>{trip.nextStop.time}</span>
            <strong>{trip.nextStop.title}</strong>
            {trip.nextStop.hint !== undefined && (
              <span className={styles.hint}>{trip.nextStop.hint}</span>
            )}
          </p>
        )}
        {trip.pendingReservations !== undefined && (
          <p className={styles.pending}>
            <Icon name="ticket" />
            {trip.pendingReservations}
          </p>
        )}
        <ButtonLink
          to={routes.trip(trip.tripId)}
          isFullWidth
          className={styles.open}
          aria-label={es.home.openLabel(trip.actionLabel, trip.destination)}
        >
          {trip.actionLabel}
        </ButtonLink>
      </div>
    </article>
  );
}
