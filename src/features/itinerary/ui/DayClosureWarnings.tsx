import { ButtonLink, Icon } from '../../../shared/ui';
import type { StopWarning } from '../model/closureWarnings';
import { RemoveStopButton } from './RemoveStopButton';
import styles from './replanning.module.css';

interface DayClosureWarningsProps {
  readonly warnings: readonly StopWarning[];
  /** `false` for someone who can only look at the trip: the warning, without the way out. */
  readonly canChange: boolean;
  readonly onRemoveStop: (stopId: string) => void;
}

/** Places the day now reaches when they are closed, above the stops, with the open options. */
export function DayClosureWarnings({ warnings, canChange, onRemoveStop }: DayClosureWarningsProps) {
  if (warnings.length === 0) {
    return null;
  }
  return (
    <>
      {warnings.map((warning, index) => (
        <section
          key={`${String(index)}-${warning.text}`}
          className={styles.deficitWarning}
          aria-label={warning.text}
        >
          <p className={styles.deficitWarningText}>
            <Icon name="alert" size={20} />
            <strong>{warning.text}</strong>
          </p>
          {canChange && warning.link !== undefined && (
            <ButtonLink to={warning.link.to} variant="secondary">
              {warning.link.label}
            </ButtonLink>
          )}
          {canChange && warning.removableStop !== undefined && (
            <RemoveStopButton stop={warning.removableStop} onRemove={onRemoveStop} />
          )}
        </section>
      ))}
    </>
  );
}
