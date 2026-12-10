import { Link, useParams } from 'react-router';
import { canReplaceTripContent } from '../../../domain/trip';
import { useCurrentTrip } from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Badge, ButtonLink, Card, EmptyState, FactList, ScreenHeader } from '../../../shared/ui';
import { buildPlaceView } from '../model/placeView';
import { GuideCard } from './GuideCard';
import styles from './itinerary.module.css';

/** Detail of a place: opening status, the guide's explanation, whether to pay, and how to get there. */
export function PlaceScreen() {
  const { tripId, trip, storage } = useCurrentTrip();
  const { placeId = '' } = useParams();
  const now = useNow();
  const view = buildPlaceView({ trip, placeId, now });
  const visit = trip.itinerary.find((stop) => stop.refId === placeId);
  const backTo = routes.day(tripId, visit?.date ?? trip.overview.startDate);
  if (view === undefined) {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={es.common.notFoundTitle} backTo={backTo} />
        <EmptyState message={es.place.notFound} />
      </div>
    );
  }
  const { place } = view;
  return (
    <div className={styles.screen}>
      <ScreenHeader title={place.name} backTo={backTo} titleSize="compact" />
      <div className={styles.placeTags}>
        {view.tag !== undefined && <Badge tone={view.tag.tone}>{view.tag.label}</Badge>}
        {place.isIndoor && <Badge tone="neutral">{es.tags.indoor}</Badge>}
        <span className={styles.openingStatus}>{view.openingStatus}</span>
      </div>
      {place.description !== undefined && <p>{place.description}</p>}
      <GuideCard sections={view.guideSections} />
      {view.guideSections.length === 0 &&
        trip.guideSections.length === 0 &&
        canReplaceTripContent(storage) && (
          <p className={styles.guideNotice}>
            {es.guide.placeNotice} <Link to={routes.guide(tripId)}>{es.guide.add}</Link>
          </p>
        )}
      {view.worthPaying !== undefined && (
        <Card title={es.place.worthPayingTitle}>
          <p className={styles.verdict}>{view.worthPaying.verdict}</p>
          {view.worthPaying.price !== undefined && <p>{view.worthPaying.price}</p>}
          {view.worthPaying.reason !== undefined && <p>{view.worthPaying.reason}</p>}
          {place.ticketsUrl !== undefined && (
            <ButtonLink href={place.ticketsUrl} variant="secondary" iconName="ticket">
              {es.place.buyTickets}
            </ButtonLink>
          )}
        </Card>
      )}
      <Card title={es.place.detailsTitle}>
        <FactList
          layout="table"
          facts={[
            ...view.facts,
            ...(view.rainPlan === undefined
              ? []
              : [
                  {
                    label: es.place.rainPlan,
                    value: (
                      <Link to={routes.place(tripId, view.rainPlan.id)}>{view.rainPlan.name}</Link>
                    ),
                  },
                ]),
          ]}
        />
      </Card>
      {view.nextLeg !== undefined && (
        <Card title={es.place.nextLegTitle}>
          <p className={styles.verdict}>{es.place.nextLegTo(view.nextLeg.destinationTitle)}</p>
          <p>{view.nextLeg.description}</p>
        </Card>
      )}
      <ButtonLink href={view.mapsUrl} iconName="pin" isFullWidth>
        {es.place.howToGetThere}
      </ButtonLink>
      <p className={styles.sourceLine}>
        {place.sourceUrl !== undefined && (
          <a href={place.sourceUrl} target="_blank" rel="noreferrer">
            {es.place.source}
          </a>
        )}{' '}
        {es.place.verifiedOn(formatShortDate(place.verifiedOn))}
        {place.unverifiedFields.length > 0 && ` · ${es.place.unverified(place.unverifiedFields)}`}
      </p>
    </div>
  );
}
