import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../../shared/ui';
import styles from './planner.module.css';

interface CollapsibleFormSectionProps {
  readonly title: string;
  /** One line under the title: what is inside, readable without opening it. */
  readonly summary: string;
  readonly iconName: IconName;
  readonly children: ReactNode;
}

/**
 * A card of the trip form that starts folded. Only for sections that cannot
 * have errors, which would otherwise stay hidden.
 */
export function CollapsibleFormSection({
  title,
  summary,
  iconName,
  children,
}: CollapsibleFormSectionProps) {
  return (
    <details className={styles.collapsible}>
      <summary className={styles.collapsibleHeader}>
        <span className={styles.legendIcon}>
          <Icon name={iconName} />
        </span>
        <span className={styles.collapsibleTitles}>
          <span className={styles.collapsibleTitle}>{title}</span>{' '}
          <span className={styles.hint}>{summary}</span>
        </span>
        <span className={styles.collapsibleChevron}>
          <Icon name="chevronDown" size={20} />
        </span>
      </summary>
      <div className={styles.collapsibleBody}>{children}</div>
    </details>
  );
}
