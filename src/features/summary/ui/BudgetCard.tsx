import { es } from '../../../shared/i18n';
import { Card } from '../../../shared/ui';
import type { BudgetPartKind, BudgetView } from '../model/summaryView';
import styles from './summary.module.css';

const PART_CLASSES: Readonly<Record<BudgetPartKind, string | undefined>> = {
  meals: styles.partMeals,
  transfers: styles.partTransfers,
  tickets: styles.partTickets,
};

/** The total per person, and a bar with what it is spent on. */
export function BudgetCard({ budget }: { readonly budget: BudgetView }) {
  const spentParts = budget.parts.filter((part) => part.amount > 0);
  return (
    <Card as="div">
      <p className={styles.total}>{budget.total}</p>
      {/* Decorative: the list below says the same in words. */}
      {spentParts.length > 0 && (
        <div className={styles.bar} aria-hidden="true">
          {spentParts.map((part) => (
            <span
              key={part.kind}
              className={PART_CLASSES[part.kind]}
              style={{ flexGrow: part.amount }}
            />
          ))}
        </div>
      )}
      <dl className={styles.parts}>
        {budget.parts.map((part) => (
          <div key={part.kind}>
            <dt>
              <span
                className={`${styles.dot ?? ''} ${PART_CLASSES[part.kind] ?? ''}`}
                aria-hidden="true"
              />
              {part.label}
            </dt>
            <dd>{part.value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.note}>{es.summary.excludes}</p>
      {budget.hasUnknownMealPrices && <p className={styles.note}>{es.summary.unknownMealPrices}</p>}
    </Card>
  );
}
