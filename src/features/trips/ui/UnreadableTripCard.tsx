import { useCopyToClipboard } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import {
  getTripLocationNote,
  type TripDeletionTarget,
  type UnreadableTripCardModel,
} from '../model/tripCard';
import { TripOptionsMenu } from './TripOptionsMenu';
import styles from './trips.module.css';

interface UnreadableTripCardProps {
  readonly card: UnreadableTripCardModel;
  readonly onDelete: (trip: TripDeletionTarget) => void;
}

/** A saved trip that no longer validates: said out loud, with its data at hand, instead of hidden. */
export function UnreadableTripCard({ card, onDelete }: UnreadableTripCardProps) {
  const clipboard = useCopyToClipboard();
  const locationNote = getTripLocationNote(card.location);
  return (
    <article className={styles.unreadableTrip}>
      <h3 className={styles.tripDestination}>{card.destination}</h3>
      <p className={styles.tripMeta}>{es.home.unreadable.description}</p>
      {locationNote !== undefined && <p className={styles.tripMeta}>{locationNote}</p>}
      <Button
        variant="secondary"
        iconName="copy"
        onClick={() => void clipboard.copy(card.sourceText)}
      >
        {clipboard.status === 'copied' ? es.home.unreadable.copied : es.home.unreadable.copy}
      </Button>
      {clipboard.status === 'failed' && <p role="alert">{es.home.unreadable.copyFailed}</p>}
      <div className={styles.unreadableOptions}>
        <TripOptionsMenu trip={card} onDelete={onDelete} />
      </div>
    </article>
  );
}
