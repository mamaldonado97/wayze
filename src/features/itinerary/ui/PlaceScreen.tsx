import { Link, useParams } from 'react-router';
import { canReplaceTripContent } from '../../../domain/trip';
import { useCurrentTrip } from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  FactList,
  Icon,
  ScreenHeader,
} from '../../../shared/ui';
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
  const canAddGuide = trip.guideSections.length === 0 && canReplaceTripContent(storage);
  // Up with «Cómo llegar» only when paying is advised: otherwise it would contradict the verdict.
  const isTicketsFirst = place.ticketsUrl !== undefined && place.recommendation === 'pay';
  const ticketsLink =
    place.ticketsUrl === undefined ? undefined : (
      <ButtonLink href={place.ticketsUrl} variant="secondary" iconName="ticket">
        {es.place.buyTickets}
      </ButtonLink>
    );
  return (
    <div className={styles.screen}>
      <ScreenHeader title={place.name} backTo={backTo} titleSize="compact" />
      {(view.tag !== undefined || place.isIndoor) && (
        <div className={styles.placeTags}>
          {view.tag !== undefined && <Badge tone={view.tag.tone}>{view.tag.label}</Badge>}
          {place.isIndoor && <Badge tone="neutral">{es.tags.indoor}</Badge>}
        </div>
      )}
      <div className={styles.placeTimes}>
        {view.plannedVisit !== undefined && (
          <p className={styles.plannedVisit}>{view.plannedVisit}</p>
        )}
        <p className={styles.openingStatus}>{view.openingStatus}</p>
      </div>
      {view.temporaryClosure !== undefined && (
        <p className={styles.placeClosure}>
          <Icon name="alert" size={18} />
          <span>
            <strong>{es.place.temporaryClosure}</strong> {view.temporaryClosure}
          </span>
        </p>
      )}
      {/* What is needed on the street first, before anything to read. */}
      <div className={styles.placeActions}>
        <ButtonLink href={view.mapsUrl} iconName="pin">
          {es.place.howToGetThere}
        </ButtonLink>
        {isTicketsFirst && ticketsLink}
      </div>
      <GuideCard
        description={place.description}
        sections={view.guideSections}
        footer={
          view.guideSections.length === 0 && canAddGuide ? (
            <p className={styles.guideNotice}>
              {es.guide.placeNotice} <Link to={routes.guide(tripId)}>{es.guide.add}</Link>
            </p>
          ) : undefined
        }
      />
      {view.worthPaying !== undefined && (
        <Card title={es.place.worthPayingTitle}>
          <p className={styles.verdict}>{view.worthPaying.verdict}</p>
          {view.worthPaying.price !== undefined && <p>{view.worthPaying.price}</p>}
          {view.worthPaying.reason !== undefined && <p>{view.worthPaying.reason}</p>}
          {!isTicketsFirst && ticketsLink}
        </Card>
      )}
      <Card title={es.place.detailsTitle}>
        <FactList
          layout="table"
          facts={[
            ...view.facts,
            ...(view.otherDaysHours.length === 0
              ? []
              : [
                  {
                    label: es.place.otherDays,
                    value: (
                      <ul className={styles.otherDaysHours}>
                        {view.otherDaysHours.map((hours) => (
                          <li key={hours}>{hours}</li>
                        ))}
                      </ul>
                    ),
                  },
                ]),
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
