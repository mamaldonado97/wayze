import { useState } from 'react';
import { canReplaceTripContent, getTripToday, type StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, ButtonLink, Icon } from '../../../shared/ui';
import styles from './GuideInvitation.module.css';

const DISMISSED_VALUE = 'true';

function getDismissedStorageKey(tripId: string): string {
  return `easytravel.guideInvitationDismissed.${tripId}`;
}

interface GuideInvitationProps {
  readonly storedTrip: StoredTrip;
  readonly now: Date;
}

/**
 * Offers the guide of the places where the trip opens, also right after saving
 * it: it is optional, and nobody looks for something they do not know exists.
 * Gone once there is a guide, the trip is over or it is turned down.
 */
export function GuideInvitation({ storedTrip, now }: GuideInvitationProps) {
  const { tripId, trip, storage } = storedTrip;
  const storageKey = getDismissedStorageKey(tripId);
  const [isDismissed, setIsDismissed] = useState(
    () => localStorage.getItem(storageKey) === DISMISSED_VALUE,
  );
  const isMissing = trip.guideSections.length === 0 && canReplaceTripContent(storage);
  const isTripOver = getTripToday(trip, now) > trip.overview.endDate;
  if (!isMissing || isTripOver || isDismissed) {
    return null;
  }
  const { title, description, dismiss } = es.guide.invitation;
  return (
    <aside className={styles.invitation} aria-label={title}>
      <span className={styles.icon}>
        <Icon name="book" size={24} />
      </span>
      <div>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
      </div>
      <div className={styles.actions}>
        <ButtonLink to={routes.guide(tripId)}>{es.guide.add}</ButtonLink>
        <Button
          variant="ghost"
          onClick={() => {
            localStorage.setItem(storageKey, DISMISSED_VALUE);
            setIsDismissed(true);
          }}
        >
          {dismiss}
        </Button>
      </div>
    </aside>
  );
}
