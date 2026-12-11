import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { calculateCenteredScrollLeft, getTabIndexForKey } from './tabRowScroll';
import { getTabRowClassName } from './tabRowClassName';
import { useHiddenEdges } from './useHiddenEdges';
import styles from './ui.module.css';

export interface TabLink {
  readonly to: string;
  readonly label: string;
  readonly detail?: string;
}

interface TabLinksProps {
  readonly label: string;
  readonly tabs: readonly TabLink[];
}

function isActiveTab(tab: TabLink, pathname: string): boolean {
  return pathname === tab.to || pathname.startsWith(`${tab.to}/`);
}

function prefersReducedMotion(): boolean {
  // Some embedded browsers (and test environments) have no matchMedia at all.
  return (
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function measureTab(row: HTMLElement, tab: HTMLElement) {
  const rowBox = row.getBoundingClientRect();
  const tabBox = tab.getBoundingClientRect();
  return {
    tabStart: tabBox.left - rowBox.left + row.scrollLeft,
    tabWidth: tabBox.width,
    rowWidth: row.clientWidth,
    scrollWidth: row.scrollWidth,
  };
}

/**
 * A row of tabs that are links (one per day). The current one is centred, so
 * the days around it show; a fade marks the edges with days out of sight.
 * Arrow keys, Home and End move between them, as in any tab list.
 */
export function TabLinks({ label, tabs }: TabLinksProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const rowRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  // The first placement happens before paint and without animation: the row appears in place.
  const hasBeenPlacedRef = useRef(false);
  const { hiddenEdges, updateHiddenEdges } = useHiddenEdges(rowRef, 'horizontal');
  const activeIndex = tabs.findIndex((tab) => isActiveTab(tab, pathname));

  useLayoutEffect(() => {
    const row = rowRef.current;
    const tab = tabRefs.current[activeIndex];
    if (row === null || tab === null || tab === undefined) {
      updateHiddenEdges();
      return;
    }
    const left = calculateCenteredScrollLeft(measureTab(row, tab));
    // Only the row scrolls (never the page, as scrollIntoView can on iOS).
    if (hasBeenPlacedRef.current && !prefersReducedMotion() && typeof row.scrollTo === 'function') {
      row.scrollTo({ left, behavior: 'smooth' });
    } else {
      row.scrollLeft = left;
    }
    hasBeenPlacedRef.current = true;
    updateHiddenEdges();
  }, [activeIndex, tabs.length, updateHiddenEdges]);

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const index = getTabIndexForKey({
      key: event.key,
      currentIndex: Math.max(activeIndex, 0),
      tabCount: tabs.length,
    });
    const tab = index === undefined ? undefined : tabs[index];
    if (index === undefined || tab === undefined) {
      return;
    }
    event.preventDefault();
    tabRefs.current[index]?.focus();
    // Replaces the entry, so stepping through days with the keyboard does not fill the history.
    void navigate(tab.to, { replace: true });
  }

  return (
    <div className={getTabRowClassName(hiddenEdges)}>
      <div
        ref={rowRef}
        role="tablist"
        aria-label={label}
        className={styles.tabs}
        onScroll={updateHiddenEdges}
        onKeyDown={moveWithKeyboard}
      >
        {tabs.map((tab, index) => {
          const isActive = index === activeIndex;
          // One tab in the page's tab order; the arrows reach the rest.
          const isFocusable = isActive || (activeIndex === -1 && index === 0);
          return (
            <Link
              key={tab.to}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              to={tab.to}
              role="tab"
              aria-selected={isActive}
              tabIndex={isFocusable ? 0 : -1}
              className={`${styles.tab ?? ''} ${isActive ? (styles.tabActive ?? '') : ''}`}
            >
              <span className={styles.tabLabel}>{tab.label}</span>
              {tab.detail !== undefined && <span className={styles.tabDetail}>{tab.detail}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
