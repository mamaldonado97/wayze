import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useHiddenEdges } from './useHiddenEdges';
import styles from './BottomSheet.module.css';

/** The scrolling content of a sheet; a fade marks the edges with more to see. */
export function BottomSheetBody({ children }: { readonly children: ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const { hiddenEdges, updateHiddenEdges } = useHiddenEdges(bodyRef, 'vertical');

  // New content («Voy tarde» with another delay) can be taller or shorter.
  useLayoutEffect(updateHiddenEdges, [children, updateHiddenEdges]);

  const frameClassName = [
    styles.bodyFrame,
    hiddenEdges.hasHiddenStart ? styles.bodyHiddenStart : undefined,
    hiddenEdges.hasHiddenEnd ? styles.bodyHiddenEnd : undefined,
  ]
    .filter((className) => className !== undefined)
    .join(' ');

  return (
    <div className={frameClassName}>
      <div ref={bodyRef} className={styles.body} onScroll={updateHiddenEdges}>
        {children}
      </div>
    </div>
  );
}
