import { useId, type ReactNode } from 'react';
import styles from './summary.module.css';

interface SummarySectionProps {
  readonly title: string;
  readonly children: ReactNode;
}

/** A titled part of the summary, set straight on the background. */
export function SummarySection({ title, children }: SummarySectionProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h2 id={titleId} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}
