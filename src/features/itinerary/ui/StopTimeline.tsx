import { Link } from 'react-router';
import { es } from '../../../shared/i18n';
import type { TransferMode } from '../../../domain/trip';
import { Badge, Icon, type IconName } from '../../../shared/ui';
import type { StopView } from '../model/dayView';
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
  none: 'walk',
};

interface StopTimelineProps {
  readonly stops: readonly StopView[];
  readonly onToggleVisited: (stop: StopView) => void;
}

function StopContent({ stop }: { readonly stop: StopView }) {
  return (
    <>
      <span className={styles.stopTime}>{stop.startTime}</span>
      <span className={styles.stopBody}>
        <span className={styles.stopHeading}>
          <span className={styles.stopTitle}>{stop.title}</span>
          {stop.tag !== undefined && <Badge tone={stop.tag.tone}>{stop.tag.label}</Badge>}
          {stop.isPassingBy && <Badge tone="passingBy">{es.tags.passingBy}</Badge>}
          {stop.reservation !== undefined && (
            <Badge tone={stop.reservation.isBooked ? 'done' : 'paid'}>
              {stop.reservation.label}
            </Badge>
          )}
          {stop.isVisited && <Badge tone="neutral">{es.day.visited}</Badge>}
        </span>
        <span className={styles.stopMeta}>{stop.meta}</span>
        {stop.description !== undefined && (
          <span className={styles.stopDescription}>{stop.description}</span>
        )}
      </span>
      {stop.link !== undefined && <Icon name="chevronRight" />}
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
      <Icon name="check" />
    </button>
  );
}

/** The stops of a day in order, with the leg to the next stop between them. */
export function StopTimeline({ stops, onToggleVisited }: StopTimelineProps) {
  return (
    <ol className={styles.timeline} aria-label={es.day.timelineLabel}>
      {stops.map((stop, index) => (
        <li
          key={stop.stopId}
          className={`${styles.timelineItem ?? ''} ${stop.isVisited ? (styles.visited ?? '') : ''}`}
        >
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
            {stop.canBeVisited && (
              <VisitedToggle
                stop={stop}
                onToggle={() => {
                  onToggleVisited(stop);
                }}
              />
            )}
          </div>
          {stop.transferToNext !== undefined && index < stops.length - 1 && (
            <p className={styles.transfer}>
              <Icon name={TRANSFER_ICONS[stop.transferMode]} size={16} />
              {stop.transferToNext}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
