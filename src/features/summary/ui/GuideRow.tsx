import { canReplaceTripContent, type StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { SummaryRow } from './SummaryRow';

/**
 * Whether the trip has its guide, with the way to add it (or write it again)
 * for whoever may change the trip. Others only see it once there is one.
 */
export function GuideRow({ storedTrip }: { readonly storedTrip: StoredTrip }) {
  const { tripId, trip, storage } = storedTrip;
  const guidedPlaceCount = new Set(trip.guideSections.map((section) => section.placeId)).size;
  const hasGuide = guidedPlaceCount > 0;
  const detail = hasGuide ? es.guide.cardReady(guidedPlaceCount) : es.guide.cardEmpty;
  if (canReplaceTripContent(storage)) {
    return (
      <SummaryRow
        iconName="book"
        title={hasGuide ? es.guide.regenerate : es.guide.add}
        detail={detail}
        action={{ to: routes.guide(tripId) }}
      />
    );
  }
  return hasGuide ? <SummaryRow iconName="book" title={es.guide.title} detail={detail} /> : null;
}
