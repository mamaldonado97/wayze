import { canReplaceTripContent, type StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { SummaryRow } from './SummaryRow';
import { SummarySection } from './SummarySection';
import styles from './summary.module.css';

/**
 * The guide the trip already has, and the way to write it again for whoever
 * may change the trip. Last on the screen: hardly anyone does it twice.
 */
export function GuideCard({ storedTrip }: { readonly storedTrip: StoredTrip }) {
  const { tripId, trip, storage } = storedTrip;
  const guidedPlaceCount = new Set(trip.guideSections.map((section) => section.placeId)).size;
  if (guidedPlaceCount === 0) {
    return null;
  }
  const detail = es.guide.cardReady(guidedPlaceCount);
  return (
    <SummarySection title={es.guide.title}>
      <div className={styles.rows}>
        {canReplaceTripContent(storage) ? (
          <SummaryRow
            iconName="book"
            title={es.guide.regenerate}
            detail={detail}
            action={{ to: routes.guide(tripId) }}
          />
        ) : (
          <SummaryRow iconName="book" title={detail} />
        )}
      </div>
    </SummarySection>
  );
}
