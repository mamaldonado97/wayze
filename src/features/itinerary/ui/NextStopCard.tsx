import type { Ref } from 'react';
import { Link } from 'react-router';
import { es } from '../../../shared/i18n';
import { Button, ButtonLink } from '../../../shared/ui';
import type { NextStopView } from '../model/nextStopView';
import styles from './itinerary.module.css';

// Wayzi, the mascot, served from public/ under the app's base path.
const MASCOT_URL = `${import.meta.env.BASE_URL}wayzi.svg`;

interface NextStopCardProps {
  readonly view: NextStopView;
  /** The card's element, so the screen knows when it has scrolled out of sight. */
  readonly ref?: Ref<HTMLDivElement>;
  /** Ticks off the stop under way; left out when the card cannot. */
  readonly onFinishCurrent?: (() => void) | undefined;
  /** Opens «¿Cuánto retraso lleváis?»; left out when the day cannot be adjusted. */
  readonly onReportDelay?: (() => void) | undefined;
}

function CurrentStopRow({
  view,
  onFinish,
}: {
  readonly view: NonNullable<NextStopView['current']>;
  readonly onFinish: (() => void) | undefined;
}) {
  return (
    <div className={styles.currentRow}>
      <span className={styles.currentTitle}>{es.day.currentStop(view.title)}</span>
      {view.canBeFinished && onFinish !== undefined && (
        <Button
          variant="secondary"
          iconName="check"
          aria-label={es.day.finishLabel(view.title)}
          onClick={onFinish}
        >
          {es.day.finishAction}
        </Button>
      )}
    </div>
  );
}

/** "Siguiente": where to go next, by the clock of the destination and the ticks. Hidden after the trip. */
export function NextStopCard({ view, ref, onFinishCurrent, onReportDelay }: NextStopCardProps) {
  const content = (
    <>
      <span className={styles.nextText}>
        <span className={styles.nextLabel}>
          <span className={styles.accentDot} aria-hidden="true" />
          {view.label}
        </span>
        <strong className={styles.nextTitle}>{view.title}</strong>
        {view.leaveHint !== undefined && <span className={styles.leaveHint}>{view.leaveHint}</span>}
      </span>
      {/* Decorative: the card already says everything in text. */}
      <img className={styles.mascot} src={MASCOT_URL} alt="" width={64} height={64} />
    </>
  );
  return (
    <div className={styles.nextCard} ref={ref}>
      {view.link === undefined ? (
        <div className={styles.nextLink}>{content}</div>
      ) : (
        <Link to={view.link} className={styles.nextLink}>
          {content}
        </Link>
      )}
      {/* Next to the link, not inside it: a button within a link is not valid nor usable. */}
      {(view.directionsUrl !== undefined || onReportDelay !== undefined) && (
        <div className={styles.nextActions}>
          {view.directionsUrl !== undefined && (
            <ButtonLink
              href={view.directionsUrl}
              iconName="pin"
              aria-label={es.day.directionsLabel(view.title)}
            >
              {es.day.directionsAction}
            </ButtonLink>
          )}
          {onReportDelay !== undefined && (
            <Button variant="secondary" iconName="clock" onClick={onReportDelay}>
              {es.day.lateAction}
            </Button>
          )}
        </div>
      )}
      {view.current !== undefined && (
        <CurrentStopRow view={view.current} onFinish={onFinishCurrent} />
      )}
    </div>
  );
}
