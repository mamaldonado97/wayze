import { es } from '../../../shared/i18n';
import styles from './welcome.module.css';

const { preview } = es.account;
const NEXT_STOP_INDEX = 1;

/**
 * A sample day of an itinerary, drawn like the day screen (stops joined by a
 * dotted line), so the first screen shows what the app does. Decorative only.
 */
export function DayPreview() {
  return (
    <div className={styles.preview} aria-hidden="true">
      <p className={styles.previewDay}>{preview.day}</p>
      <ol className={styles.previewStops}>
        {preview.stops.map((stop, index) => {
          const isNext = index === NEXT_STOP_INDEX;
          const className = [
            styles.previewStop,
            index < NEXT_STOP_INDEX ? styles.previewDone : undefined,
            isNext ? styles.previewNext : undefined,
          ]
            .filter((name) => name !== undefined)
            .join(' ');
          return (
            <li key={stop.name} className={className}>
              <span className={styles.previewTime}>{stop.time}</span>
              <span className={styles.previewName}>{stop.name}</span>
              {isNext && <span className={styles.previewBadge}>{preview.next}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
