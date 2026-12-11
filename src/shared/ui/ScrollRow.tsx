import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { getTabRowClassName } from './tabRowClassName';
import { useHiddenEdges } from './useHiddenEdges';
import styles from './ui.module.css';

/** Items side by side that scroll when they do not fit; a fade marks the edges with more to see. */
export function ScrollRow({ children }: { readonly children: ReactNode }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const { hiddenEdges, updateHiddenEdges } = useHiddenEdges(rowRef, 'horizontal');

  useLayoutEffect(updateHiddenEdges, [children, updateHiddenEdges]);

  return (
    <div className={getTabRowClassName(hiddenEdges)}>
      <div ref={rowRef} className={styles.tabs} onScroll={updateHiddenEdges}>
        {children}
      </div>
    </div>
  );
}
