import { es } from '../../../shared/i18n';
import type { TopicView } from '../model/summaryTopics';
import type { SummaryView } from '../model/summaryView';
import { SummaryRow } from './SummaryRow';
import { SummarySection } from './SummarySection';
import styles from './summary.module.css';

interface EssentialsCardProps {
  readonly view: SummaryView;
  readonly onOpenTopic: (topic: TopicView) => void;
}

/** What to have at hand, one line each: where to sleep, the travel pass and the notices. */
export function EssentialsCard({ view, onOpenTopic }: EssentialsCardProps) {
  const { accommodation, passes, notices } = view;
  if (accommodation === undefined && passes.length === 0 && notices === undefined) {
    return null;
  }
  return (
    <SummarySection title={es.summary.essentialsTitle}>
      <div className={styles.rows}>
        {accommodation !== undefined && (
          <SummaryRow
            iconName="pin"
            title={accommodation.title}
            detail={accommodation.address}
            actionText={es.summary.directionsToAccommodation}
            action={{ href: accommodation.directionsUrl }}
          />
        )}
        {passes.map(({ topic, detail }) => (
          <SummaryRow
            key={topic.id}
            iconName={topic.iconName}
            title={topic.title}
            detail={detail}
            action={{
              onOpen: () => {
                onOpenTopic(topic);
              },
            }}
          />
        ))}
        {notices !== undefined && (
          <SummaryRow
            iconName={notices.iconName}
            tone="warm"
            title={notices.title}
            detail={notices.items[0]?.text}
            count={notices.items.length}
            action={{
              onOpen: () => {
                onOpenTopic(notices);
              },
            }}
          />
        )}
      </div>
    </SummarySection>
  );
}
