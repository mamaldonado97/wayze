import { Link } from 'react-router';
import { routes } from '../../../shared/lib';
import type { TripDeletionTarget } from '../model/tripCard';
import type { TripRowView } from '../model/tripsView';
import { TripOptionsMenu } from './TripOptionsMenu';
import styles from './TripRow.module.css';

interface TripRowProps {
  readonly trip: TripRowView;
  readonly onDelete: (trip: TripDeletionTarget) => void;
}

export function TripRow({ trip, onDelete }: TripRowProps) {
  return (
    <article className={`${styles.row ?? ''} ${trip.isPast ? (styles.past ?? '') : ''}`}>
      <Link to={routes.trip(trip.tripId)} className={styles.link}>
        <span className={styles.date} aria-hidden="true">
          <strong>{trip.startDay}</strong>
          {trip.startMonth}
        </span>
        <span className={styles.text}>
          <h3 className={styles.destination}>{trip.destination}</h3>
          <span>{trip.dates}</span>
          {trip.pendingReservations !== undefined && (
            <span className={styles.pending}>{trip.pendingReservations}</span>
          )}
          {trip.sharedNote !== undefined && <span>{trip.sharedNote}</span>}
        </span>
      </Link>
      <TripOptionsMenu trip={trip} onDelete={onDelete} />
    </article>
  );
}
