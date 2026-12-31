import { useState } from 'react';
import { Link } from 'react-router';
import { es } from '../../../shared/i18n';
import type { TransferMode } from '../../../domain/trip';
import { Badge, Icon, type IconName } from '../../../shared/ui';
import { getFoldedStopCount, type StopView } from '../model/dayView';
import styles from './itinerary.module.css';

const TRANSFER_ICONS: Readonly<Record<TransferMode, IconName>> = {
  walk: 'walk',
  metro: 'metro',
  train: 'metro',
  tram: 'tram',
  funicular: 'tram',
  bus: 'bus',
  ferry: 'ferry',
  taxi: 'car',
  car: 'car',
  none: 'walk',
};

interface StopTimelineProps {
  readonly stops: readonly StopView[];
  /** How many stops come before the current one: they start folded behind «Ver N paradas anteriores». */
  readonly earlierStopCount: number;
  readonly onToggleVisited: (stop: StopView) => void;
}

function StopBadges({ stop }: { readonly stop: StopView }) {
  return (
    <>
      {stop.progress === 'underWay' && <Badge tone="now">{es.day.nowBadge}</Badge>}
      {stop.tag !== undefined && <Badge tone={stop.tag.tone}>{stop.tag.label}</Badge>}
      {stop.isPassingBy && <Badge tone="passingBy">{es.tags.passingBy}</Badge>}
      {stop.reservation !== undefined && (
        <Badge tone={stop.reservation.isBooked ? 'done' : 'paid'}>{stop.reservation.label}</Badge>
      )}
      {stop.isVisited && <Badge tone="neutral">{es.day.visited}</Badge>}
    </>
  );
}

function StopContent({ stop }: { readonly stop: StopView }) {
  const hasLink = stop.link !== undefined;
  return (
    <>
      <span className={styles.stopHeading}>
        <span className={styles.stopTime}>{stop.startTime}</span>
        <span className={styles.stopTitle}>{stop.title}</span>
      </span>
      <span className={styles.stopMeta}>
        {stop.meta}
        <StopBadges stop={stop} />
      </span>
      {stop.description !== undefined && (
        // Cut short only where opening the stop shows the whole text.
        <span
          className={`${styles.stopDescription ?? ''} ${hasLink ? (styles.stopDescriptionShort ?? '') : ''}`}
        >
          {stop.description}
        </span>
      )}
    </>
  );
}

function VisitedToggle({
  stop,
  onToggle,
}: {
  readonly stop: StopView;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.visitedToggle}
      aria-pressed={stop.isVisited}
      aria-label={es.day.markVisited(stop.title)}
      onClick={onToggle}
    >
      {/* Empty while pending: a check mark there read as already visited. */}
      <span className={styles.visitedMark}>
        {stop.isVisited && <Icon name="check" size={18} />}
      </span>
    </button>
  );
}

function TimelineItem({
  stop,
  isLast,
  onToggleVisited,
}: {
  readonly stop: StopView;
  readonly isLast: boolean;
  readonly onToggleVisited: (stop: StopView) => void;
}) {
  const className = [
    styles.timelineItem,
    stop.isVisited ? styles.visited : undefined,
    stop.progress === undefined ? undefined : styles.focusItem,
  ]
    .filter((name) => name !== undefined)
    .join(' ');
  return (
    <li
      id={stop.elementId}
      className={className}
      aria-current={stop.progress === undefined ? undefined : 'step'}
    >
      {/* The line «ahora» before the stop the travellers are heading to. */}
      {stop.progress === 'upcoming' && (
        <span className={styles.nowLine}>
          <span className={styles.visuallyHidden}>{es.day.upcomingMarker}</span>
        </span>
      )}
      {/* Running late, no line: it would read as ahead of time. */}
      {stop.progress === 'upcomingLate' && (
        <span className={styles.visuallyHidden}>{es.day.upcomingMarker}</span>
      )}
      <div className={styles.stop}>
        {stop.link === undefined ? (
          <div className={styles.stopMain}>
            <StopContent stop={stop} />
          </div>
        ) : (
          <Link to={stop.link} className={`${styles.stopMain ?? ''} ${styles.stopLink ?? ''}`}>
            <StopContent stop={stop} />
          </Link>
        )}
        {(stop.canBeVisited || stop.mapsUrl !== undefined) && (
          <div className={styles.stopActions}>
            {stop.canBeVisited && (
              <VisitedToggle
                stop={stop}
                onToggle={() => {
                  onToggleVisited(stop);
                }}
              />
            )}
            {/* Beside the link, not in it: without opening the place first. */}
            {stop.mapsUrl !== undefined && (
              <a
                href={stop.mapsUrl}
                className={styles.stopDirections}
                aria-label={es.day.directionsLabel(stop.title)}
                target="_blank"
                rel="noreferrer"
              >
                <span className={styles.stopDirectionsMark}>
                  <Icon name="pin" size={18} />
                </span>
              </a>
            )}
          </div>
        )}
      </div>
      {stop.transferToNext !== undefined && !isLast && (
        <p className={styles.transfer}>
          <Icon name={TRANSFER_ICONS[stop.transferMode]} size={16} />
          {stop.transferToNext}
        </p>
      )}
    </li>
  );
}

/**
 * The stops of a day in order, with the leg to the next stop between them.
 * Today, the stops before the current one start folded away.
 */
export function StopTimeline({ stops, earlierStopCount, onToggleVisited }: StopTimelineProps) {
  const [isShowingEarlier, setIsShowingEarlier] = useState(false);
  const [countAtOpening] = useState(earlierStopCount);
  const foldedCount = getFoldedStopCount({ countAtOpening, countNow: earlierStopCount });
  const hiddenCount = isShowingEarlier ? 0 : foldedCount;
  return (
    <ol className={styles.timeline} aria-label={es.day.timelineLabel}>
      {foldedCount > 0 && (
        <li className={styles.earlierToggleItem}>
          <button
            type="button"
            className={styles.earlierToggle}
            aria-expanded={isShowingEarlier}
            onClick={() => {
              setIsShowingEarlier(!isShowingEarlier);
            }}
          >
            <Icon name={isShowingEarlier ? 'chevronUp' : 'chevronDown'} size={18} />
            {isShowingEarlier ? es.day.hideEarlierStops : es.day.showEarlierStops(foldedCount)}
          </button>
        </li>
      )}
      {stops.slice(hiddenCount).map((stop, index, shownStops) => (
        <TimelineItem
          key={stop.stopId}
          stop={stop}
          isLast={index === shownStops.length - 1}
          onToggleVisited={onToggleVisited}
        />
      ))}
    </ol>
  );
}
