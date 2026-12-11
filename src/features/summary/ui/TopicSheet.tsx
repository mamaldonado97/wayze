import { es } from '../../../shared/i18n';
import { Badge, BottomSheet, ButtonLink } from '../../../shared/ui';
import type { TopicView } from '../model/summaryTopics';
import styles from './summary.module.css';

interface TopicSheetProps {
  readonly topic: TopicView;
  readonly onClose: () => void;
}

/** One topic of the summary, to read without leaving the screen. */
export function TopicSheet({ topic, onClose }: TopicSheetProps) {
  return (
    <BottomSheet title={topic.title} closeLabel={es.summary.closeSheet} onClose={onClose}>
      <ul className={styles.items}>
        {topic.items.map((item) => (
          <li key={`${item.label ?? ''}-${item.text}`} className={styles.item}>
            {item.label !== undefined && <Badge tone={item.tone}>{item.label}</Badge>}
            <p>{item.text}</p>
          </li>
        ))}
      </ul>
      {topic.url !== undefined && (
        <ButtonLink href={topic.url} variant="secondary" iconName="external" isFullWidth>
          {es.summary.passMoreInformation}
        </ButtonLink>
      )}
    </BottomSheet>
  );
}
