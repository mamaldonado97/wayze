import { useState } from 'react';
import { TimeZoneNotice } from '../../itinerary';
import { useCurrentTrip } from '../../trips';
import { es, formatDateRange } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { ButtonLink, ScreenHeader } from '../../../shared/ui';
import type { TopicView } from '../model/summaryTopics';
import { buildSummaryView } from '../model/summaryView';
import { BudgetCard } from './BudgetCard';
import { DayStrip } from './DayStrip';
import { EssentialsCard } from './EssentialsCard';
import { GuideCard } from './GuideCard';
import { SummarySection } from './SummarySection';
import { TopicGrid } from './TopicGrid';
import { TopicSheet } from './TopicSheet';
import styles from './summary.module.css';

/** The trip at a glance: the essentials, the budget, the days and what to look up. */
export function SummaryScreen() {
  const storedTrip = useCurrentTrip();
  const { tripId, trip, mealSelections, storage } = storedTrip;
  const [openTopic, setOpenTopic] = useState<TopicView>();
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
      <EssentialsCard storedTrip={storedTrip} view={view} onOpenTopic={setOpenTopic} />
      <SummarySection title={es.summary.budgetTitle}>
        <BudgetCard budget={view.budget} storedTrip={storedTrip} />
      </SummarySection>
      <SummarySection title={es.summary.daysTitle}>
        <DayStrip days={view.days} />
      </SummarySection>
      {view.practicalTopics.length > 0 && (
        <SummarySection title={es.summary.practicalTitle}>
          <TopicGrid topics={view.practicalTopics} onOpenTopic={setOpenTopic} />
        </SummarySection>
      )}
      <GuideCard storedTrip={storedTrip} />
      {openTopic !== undefined && (
        <TopicSheet
          topic={openTopic}
          onClose={() => {
            setOpenTopic(undefined);
          }}
        />
      )}
    </div>
  );
}
