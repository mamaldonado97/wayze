import { es } from '../../../shared/i18n';
import { ButtonLink } from '../../../shared/ui';
import type { NextStopView } from '../model/nextStopView';
import styles from './itinerary.module.css';

interface NextStopBarProps {
  readonly view: NextStopView;
  /** Brings the stop into view in the timeline; left out when it is not on this day. */
  readonly onShowInTimeline: (() => void) | undefined;
}

/**
 * The «Siguiente» card, compact, over the bottom navigation once the card has
 * scrolled out of sight: where to go and «Cómo llegar» stay one tap away.
 */
export function NextStopBar({ view, onShowInTimeline }: NextStopBarProps) {
  const text = (
    <>
      <span className={styles.nextLabel}>
        <span className={styles.accentDot} aria-hidden="true" />
        {view.label}
      </span>{' '}
      <span className={styles.nextBarTitle}>{view.title}</span>
    </>
  );
  return (
    <aside className={styles.nextBar} aria-label={es.day.nextStopBarLabel}>
      {onShowInTimeline === undefined ? (
        <span className={styles.nextBarText}>{text}</span>
      ) : (
        // Named by its own text, «Siguiente · 12:15 Comida en Belém», as seen.
        <button type="button" className={styles.nextBarText} onClick={onShowInTimeline}>
          {text}
        </button>
      )}
      {view.directionsUrl !== undefined && (
        <ButtonLink
          href={view.directionsUrl}
          iconName="pin"
          isIconOnly
          aria-label={es.day.directionsLabel(view.title)}
        />
      )}
    </aside>
  );
}
