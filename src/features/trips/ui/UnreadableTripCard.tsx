import { useCopyToClipboard } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { Badge, Button } from '../../../shared/ui';
import {
  describeTripDeletion,
  getTripLocationBadge,
  type UnreadableTripCardModel,
} from '../model/tripCard';
import styles from './trips.module.css';

interface UnreadableTripCardProps {
  readonly card: UnreadableTripCardModel;
  readonly onDelete: (card: UnreadableTripCardModel) => void;
}

/** A saved trip that no longer validates: said out loud, with its data at hand, instead of hidden. */
export function UnreadableTripCard({ card, onDelete }: UnreadableTripCardProps) {
  const clipboard = useCopyToClipboard();
  const locationBadge = getTripLocationBadge(card);
  return (
    <article className={styles.tripCard}>
      <div className={styles.unreadableTrip}>
        <h2 className={styles.tripDestination}>{card.destination}</h2>
        <p className={styles.tripMeta}>{es.home.unreadable.description}</p>
        <span className={styles.tripBadges}>
          <Badge tone={locationBadge.tone}>{locationBadge.label}</Badge>
        </span>
        <Button
          variant="secondary"
          iconName="copy"
          onClick={() => void clipboard.copy(card.sourceText)}
        >
          {clipboard.status === 'copied' ? es.home.unreadable.copied : es.home.unreadable.copy}
        </Button>
        {clipboard.status === 'failed' && <p role="alert">{es.home.unreadable.copyFailed}</p>}
      </div>
      <Button
        variant="danger"
        isIconOnly
        iconName="trash"
        aria-label={describeTripDeletion(card).label}
        onClick={() => {
          onDelete(card);
        }}
      />
    </article>
  );
}
