import { canReplaceTripContent, type StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { SummaryRow } from './SummaryRow';
import { SummarySection } from './SummarySection';
import styles from './summary.module.css';

/**
 * Whether the trip has its guide, with the way to add it (or write it again)
 * for whoever may change the trip. Last on the screen: it is done once. Others only see it once there is one.
 */
export function GuideCard({ storedTrip }: { readonly storedTrip: StoredTrip }) {
  const { tripId, trip, storage } = storedTrip;
  const guidedPlaceCount = new Set(trip.guideSections.map((section) => section.placeId)).size;
  const hasGuide = guidedPlaceCount > 0;
  const detail = hasGuide ? es.guide.cardReady(guidedPlaceCount) : es.guide.cardEmpty;
  const canWriteGuide = canReplaceTripContent(storage);
  if (!hasGuide && !canWriteGuide) {
    return null;
  }
  return (
    <SummarySection title={es.guide.title}>
      <div className={styles.rows}>
        {canWriteGuide ? (
          <SummaryRow
            iconName="book"
            title={hasGuide ? es.guide.regenerate : es.guide.add}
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
