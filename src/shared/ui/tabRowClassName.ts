import type { HiddenEdges } from './hiddenEdges';
import styles from './ui.module.css';

/** The frame of a row that scrolls sideways, fading the edges with content out of sight. */
export function getTabRowClassName({ hasHiddenStart, hasHiddenEnd }: HiddenEdges): string {
  return [
    styles.tabRow,
    hasHiddenStart ? styles.tabRowHiddenStart : undefined,
    hasHiddenEnd ? styles.tabRowHiddenEnd : undefined,
  ]
    .filter((className) => className !== undefined)
    .join(' ');
}
