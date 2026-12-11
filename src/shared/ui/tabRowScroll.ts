/** Where a tab sits inside its scrolling row, in pixels from the row's start. */
export interface TabRowGeometry {
  readonly tabStart: number;
  readonly tabWidth: number;
  readonly rowWidth: number;
  readonly scrollWidth: number;
}

/**
 * The row's scroll position that centres a tab, so the days on both sides of
 * it show too. Clamped: the first and last days stay against their edge.
 */
export function calculateCenteredScrollLeft(geometry: TabRowGeometry): number {
  const { tabStart, tabWidth, rowWidth, scrollWidth } = geometry;
  const centered = tabStart - (rowWidth - tabWidth) / 2;
  const maximum = Math.max(0, scrollWidth - rowWidth);
  return Math.min(Math.max(0, centered), maximum);
}

/** The tab an arrow key moves to: Home and End jump to the ends, arrows stop at them. */
export function getTabIndexForKey(params: {
  readonly key: string;
  readonly currentIndex: number;
  readonly tabCount: number;
}): number | undefined {
  const { key, currentIndex, tabCount } = params;
  const lastIndex = tabCount - 1;
  switch (key) {
    case 'ArrowRight':
      return Math.min(currentIndex + 1, lastIndex);
    case 'ArrowLeft':
      return Math.max(currentIndex - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return lastIndex;
    default:
      return undefined;
  }
}
