import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import type { RemovableStop } from '../model/closureWarnings';
import styles from './replanning.module.css';

interface RemovedStopListProps {
  readonly stops: readonly RemovableStop[];
  readonly onRestore: (stopId: string) => void;
}

/** The visits the preview takes off the day, each with «Deshacer». */
export function RemovedStopList({ stops, onRestore }: RemovedStopListProps) {
  const { preview } = es.replanning;
  if (stops.length === 0) {
    return null;
  }
  return (
    <ul className={styles.previewList} aria-label={preview.removedLabel}>
      {stops.map((stop) => (
        <li key={stop.stopId} className={styles.removedStop}>
          <span>{preview.removed(stop.title)}</span>
          <Button
            variant="ghost"
            aria-label={preview.restoreLabel(stop.title)}
            onClick={() => {
              onRestore(stop.stopId);
            }}
          >
            {preview.restore}
          </Button>
        </li>
      ))}
    </ul>
  );
}
