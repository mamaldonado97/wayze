import { Link } from 'react-router';
import { es } from '../../../shared/i18n';
import { ScrollRow } from '../../../shared/ui';
import type { DaySummaryView } from '../model/summaryView';
import styles from './summary.module.css';

/** The days side by side; long trips scroll sideways instead of making the screen longer. */
export function DayStrip({ days }: { readonly days: readonly DaySummaryView[] }) {
  return (
    <ScrollRow>
      {days.map((day) => (
        <Link key={day.date} to={day.link} className={styles.day}>
          <strong>{day.title}</strong>
          <span className={styles.dayDetail}>{day.detail}</span>
          {day.isHoliday && <span className={styles.dayDetail}>{es.summary.holiday}</span>}
        </Link>
      ))}
    </ScrollRow>
  );
}
