import { Link } from 'react-router';
import { TimeZoneNotice } from '../../itinerary';
import { useCurrentTrip } from '../../trips';
import { es, formatDateRange, formatMoney } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Badge, ButtonLink, Card, FactList, ScreenHeader } from '../../../shared/ui';
import { buildSummaryView } from '../model/summaryView';
import { TripGuideCard } from './TripGuideCard';
import styles from './summary.module.css';

/** Budget per person, notices, a card per day and the practical information. */
export function SummaryScreen() {
  const storedTrip = useCurrentTrip();
  const { tripId, trip, mealSelections, storage } = storedTrip;
  const view = buildSummaryView({ trip, tripId, selections: mealSelections });
  return (
    <div className={styles.screen}>
      <ScreenHeader
        title={es.summary.title}
        subtitle={`${trip.overview.destination} · ${formatDateRange(trip.overview.startDate, trip.overview.endDate)}`}
        backTo={routes.home()}
        actions={
          storage.kind === 'cloud' ? (
            <ButtonLink to={routes.share(tripId)} variant="secondary" iconName="share">
              {storage.role === 'owner' ? es.sharing.openAction : es.sharing.peopleAction}
            </ButtonLink>
          ) : undefined
        }
      />
      <TimeZoneNotice trip={trip} />
      {view.accommodation !== undefined && (
        <Card title={view.accommodation.title}>
          <p className={styles.accommodationAddress}>{view.accommodation.address}</p>
          <ButtonLink href={view.accommodation.directionsUrl} iconName="pin" isFullWidth>
            {es.summary.directionsToAccommodation}
          </ButtonLink>
        </Card>
      )}

      <TripGuideCard storedTrip={storedTrip} />

      <Card title={es.summary.budgetTitle}>
        <FactList layout="table" facts={view.budgetFacts} />
        <p className={styles.note}>{es.summary.excludes}</p>
        {view.budget.hasUnknownMealPrices && (
          <p className={styles.note}>{es.summary.unknownMealPrices}</p>
        )}
      </Card>

      <Card title={es.summary.noticesTitle}>
        {trip.notices.length === 0 ? (
          <p>{es.summary.noNotices}</p>
        ) : (
          <ul className={styles.list}>
            {trip.notices.map((notice) => (
              <li key={`${notice.kind}-${notice.message}`} className={styles.notice}>
                <Badge tone={notice.kind === 'reserve' ? 'paid' : 'neutral'}>
                  {es.summary.noticeKinds[notice.kind]}
                </Badge>
                <p>{notice.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section aria-labelledby="days-title" className={styles.days}>
        <h2 id="days-title" className={styles.sectionTitle}>
          {es.summary.daysTitle}
        </h2>
        {view.days.map((day) => (
          <Link key={day.date} to={day.link} className={styles.dayCard}>
            <strong>{day.title}</strong>
            <span>{day.details.join(' · ')}</span>
            {day.events !== undefined && <span className={styles.note}>{day.events}</span>}
          </Link>
        ))}
      </section>

      <Card title={es.summary.transportTitle}>
        <ul className={styles.list}>
          {trip.transportOptions.map((option) => (
            <li key={option.id} className={styles.notice}>
              {option.isRecommended && <Badge tone="free">{es.summary.recommended}</Badge>}
              <p>
                {option.description}
                {option.price !== undefined &&
                  ` · ${formatMoney(option.price, trip.overview.currency)}`}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={es.summary.practicalTitle}>
        <FactList
          layout="table"
          facts={trip.practicalInfo.map((info) => ({
            label: es.summary.practicalCategories[info.category],
            value: info.fact,
          }))}
        />
      </Card>
    </div>
  );
}
