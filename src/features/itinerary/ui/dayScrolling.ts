import { useEffect, useRef, useState } from 'react';
import { NavigationType, useNavigationType } from 'react-router';

function isFullyInView(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= window.innerHeight;
}

function prefersReducedMotion(): boolean {
  // jsdom, in the tests, has no matchMedia.
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Brings a stop of the timeline into view (its `scroll-margin-top` leaves the
 * stop before it peeking) and moves the keyboard focus to it, so that
 * whoever does not see the screen lands there too.
 */
export function scrollToStop(elementId: string): void {
  const element = document.getElementById(elementId);
  if (element === null) {
    return;
  }
  element.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  element.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
}

/**
 * On opening a day, jumps (without animating) to the stop the travellers are
 * at when it is out of sight. Not when coming back: React Router puts the
 * screen where it was left. Once per day opened, not each time the clock ticks.
 */
export function useScrollToStopOnEntry(params: {
  readonly date: string;
  readonly elementId: string | undefined;
}): void {
  const { date, elementId } = params;
  const navigationType = useNavigationType();
  const scrolledDateRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (scrolledDateRef.current === date) {
      return;
    }
    scrolledDateRef.current = date;
    const element = elementId === undefined ? null : document.getElementById(elementId);
    if (navigationType === NavigationType.Pop || element === null || isFullyInView(element)) {
      return;
    }
    element.scrollIntoView({ block: 'start' });
  }, [date, elementId, navigationType]);
}

/**
 * Whether an element has scrolled up out of sight: attach the returned ref to
 * it. Always `false` where the browser cannot tell (no `IntersectionObserver`)
 * and while the element is not on screen at all.
 */
export function useIsScrolledPast(): readonly [(element: Element | null) => void, boolean] {
  const [element, setElement] = useState<Element | null>(null);
  const [isScrolledPast, setIsScrolledPast] = useState(false);
  useEffect(() => {
    if (element === null || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry !== undefined) {
        setIsScrolledPast(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return [setElement, element !== null && isScrolledPast];
}
