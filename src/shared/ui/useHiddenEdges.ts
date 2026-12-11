import { useCallback, useEffect, useState, type RefObject } from 'react';
import { areSameEdges, getHiddenEdges, NO_HIDDEN_EDGES, type ScrollExtent } from './hiddenEdges';

type ScrollAxis = 'horizontal' | 'vertical';

function measureScroll(element: HTMLElement, axis: ScrollAxis): ScrollExtent {
  return axis === 'horizontal'
    ? {
        position: element.scrollLeft,
        visibleSize: element.clientWidth,
        contentSize: element.scrollWidth,
      }
    : {
        position: element.scrollTop,
        visibleSize: element.clientHeight,
        contentSize: element.scrollHeight,
      };
}

/**
 * The ends of a scrolling element with content out of sight, to fade them.
 * Call `updateHiddenEdges` when it scrolls and when its content changes.
 */
export function useHiddenEdges(scrollerRef: RefObject<HTMLElement | null>, axis: ScrollAxis) {
  const [hiddenEdges, setHiddenEdges] = useState(NO_HIDDEN_EDGES);

  const updateHiddenEdges = useCallback(() => {
    if (scrollerRef.current === null) {
      return;
    }
    const edges = getHiddenEdges(measureScroll(scrollerRef.current, axis));
    setHiddenEdges((previous) => (areSameEdges(previous, edges) ? previous : edges));
  }, [scrollerRef, axis]);

  useEffect(() => {
    window.addEventListener('resize', updateHiddenEdges);
    return () => {
      window.removeEventListener('resize', updateHiddenEdges);
    };
  }, [updateHiddenEdges]);

  return { hiddenEdges, updateHiddenEdges };
}
