import { Icon } from '../../../shared/ui';
import type { TopicView } from '../model/summaryTopics';
import styles from './summary.module.css';

interface TopicGridProps {
  readonly topics: readonly TopicView[];
  readonly onOpenTopic: (topic: TopicView) => void;
}

/** What to look up, as icons: each one opens its text. */
export function TopicGrid({ topics, onOpenTopic }: TopicGridProps) {
  return (
    <div className={styles.topics}>
      {topics.map((topic) => (
        <button
          key={topic.id}
          type="button"
          className={styles.topic}
          aria-haspopup="dialog"
          onClick={() => {
            onOpenTopic(topic);
          }}
        >
          <span className={styles.iconBox}>
            <Icon name={topic.iconName} />
          </span>
          {topic.title}
        </button>
      ))}
    </div>
  );
}
