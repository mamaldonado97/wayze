import { useId } from 'react';
import { es } from '../../../shared/i18n';
import { Button, Icon } from '../../../shared/ui';
import type { DayChangesView } from '../model/dayChangesView';
import styles from './replanning.module.css';

interface DayChangesCardProps {
  readonly view: DayChangesView;
  /** `false` for someone who can only look at the trip: the card only lists the changes. */
  readonly canChange: boolean;
  readonly onRestore: (stopId: string) => void;
  readonly onReset: () => void;
}

/**
 * «Cambios en este día», after the last stop: what moved the day, a skipped
 * stop to bring back, and «Volver al plan original». There is no «undo the
 * last one»: it is not clear which one that is (ADR 0016).
 */
export function DayChangesCard({ view, canChange, ...actions }: DayChangesCardProps) {
  const titleId = useId();
  const { changes } = es.replanning;
  return (
    <section className={styles.changesCard} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.changesTitle}>
        <Icon name="summary" />
        {changes.title}
      </h2>
      <ul className={styles.changesList}>
        {view.rows.map((row) => (
          <li key={row.key} className={styles.changeRow}>
            <span>{row.label}</span>
            {row.restore !== undefined && canChange ? (
              <span className={styles.changeAction}>
                <span className={styles.changeDetail}>{row.detail}</span>
                <Button
                  variant="secondary"
                  aria-label={row.restore.label}
                  onClick={() => {
                    if (row.restore !== undefined) {
                      actions.onRestore(row.restore.stopId);
                    }
                  }}
                >
                  {changes.restore}
                </Button>
              </span>
            ) : (
              <span className={styles.changeDetail}>{row.detail}</span>
            )}
          </li>
        ))}
      </ul>
      {canChange && view.hasDayChanges && (
        <div className={styles.changesActions}>
          <Button variant="secondary" isFullWidth onClick={actions.onReset}>
            {changes.resetDay}
          </Button>
        </div>
      )}
    </section>
  );
}
