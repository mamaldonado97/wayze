import { Link } from 'react-router';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import { getNextStop, getStopId, type MealSelections, type Trip } from '../../../domain/trip';
import { es, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, ButtonLink } from '../../../shared/ui';
import { buildNextStopDirectionsUrl } from '../model/nextStopDirections';
import styles from './itinerary.module.css';

// Wayzi, the mascot, served from public/ under the app's base path.
const MASCOT_URL = `${import.meta.env.BASE_URL}wayzi.svg`;

interface NextStopCardProps {
  readonly trip: Trip;
  readonly tripId: string;
  /** The day on screen: the label adds the date only when the next stop is on another one. */
  readonly date: IsoDate;
  readonly now: Date;
  /** The restaurant chosen for a meal is where «Cómo llegar» goes. */
  readonly mealSelections: MealSelections;
  /** Opens «¿Cuánto retraso lleváis?»; left out when the day cannot be adjusted. */
  readonly onReportDelay?: (() => void) | undefined;
}

/** "Siguiente": the next stop to start, by the clock of the destination. Hidden after the trip. */
export function NextStopCard(props: NextStopCardProps) {
  const { trip, tripId, date, now, onReportDelay } = props;
  const nextStop = getNextStop(trip, now);
  if (nextStop === undefined) {
    return null;
  }
  const directionsUrl = buildNextStopDirectionsUrl({
    trip,
    stop: nextStop,
    mealSelections: props.mealSelections,
    now,
  });
  const link =
    nextStop.kind === 'activity'
      ? routes.place(tripId, nextStop.refId)
      : routes.meal(tripId, getStopId(nextStop));
  const content = (
    <>
      <span className={styles.nextText}>
        <span className={styles.nextLabel}>
          <span className={styles.accentDot} aria-hidden="true" />
          {es.day.nextLabel(
            formatTimeOfDay(nextStop.startTime),
            nextStop.date === date ? undefined : formatShortDate(nextStop.date),
          )}
        </span>
        <strong className={styles.nextTitle}>{nextStop.title}</strong>
      </span>
      {/* Decorative: the card already says everything in text. */}
      <img className={styles.mascot} src={MASCOT_URL} alt="" width={64} height={64} />
    </>
  );
  return (
    <div className={styles.nextCard}>
      {nextStop.kind === 'activity' || nextStop.kind === 'meal' ? (
        <Link to={link} className={styles.nextLink}>
          {content}
        </Link>
      ) : (
        <div className={styles.nextLink}>{content}</div>
      )}
      {/* Next to the link, not inside it: a button within a link is not valid nor usable. */}
      {(directionsUrl !== undefined || onReportDelay !== undefined) && (
        <div className={styles.nextActions}>
          {directionsUrl !== undefined && (
            <ButtonLink
              href={directionsUrl}
              iconName="pin"
              aria-label={es.day.directionsLabel(nextStop.title)}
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
    </div>
  );
}
