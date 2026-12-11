import { es } from '../../../shared/i18n';
import { ButtonLink, Icon } from '../../../shared/ui';
import type { DayDeficitView } from '../model/dayDeficitView';
import styles from './replanning.module.css';

interface DayDeficitWarningProps {
  readonly view: DayDeficitView;
  /** `false` for someone who can only look at the trip: the warning, without the way out. */
  readonly canChange: boolean;
}

/** The day no longer reaches a fixed time: says so above the stops and leads to «Ajustar itinerario». */
export function DayDeficitWarning({ view, canChange }: DayDeficitWarningProps) {
  return (
    <section className={styles.deficitWarning} aria-label={view.title}>
      <p className={styles.deficitWarningText}>
        <Icon name="alert" size={20} />
        <span>
          <strong>{view.title}</strong> {view.alsoMissed.join(' ')} {canChange && view.detail}
        </span>
      </p>
      {canChange && (
        <ButtonLink to={view.adjustLink} variant="secondary" iconName="clock">
          {es.replanning.deficit.action}
        </ButtonLink>
      )}
    </section>
  );
}
