import { describe, expect, it } from 'vitest';
import { calculateCenteredScrollLeft, getTabIndexForKey } from './tabRowScroll';

describe('calculateCenteredScrollLeft', () => {
  const row = { tabWidth: 100, rowWidth: 300, scrollWidth: 700 };

  it('centres a tab in the middle of the row', () => {
    expect(calculateCenteredScrollLeft({ ...row, tabStart: 300 })).toBe(200);
  });

  it('keeps the first and last tabs against their edge', () => {
    expect(calculateCenteredScrollLeft({ ...row, tabStart: 0 })).toBe(0);
    expect(calculateCenteredScrollLeft({ ...row, tabStart: 600 })).toBe(400);
  });

  it('does not scroll a row that fits', () => {
    expect(
      calculateCenteredScrollLeft({
        tabStart: 200,
        tabWidth: 100,
        rowWidth: 300,
        scrollWidth: 300,
      }),
    ).toBe(0);
  });
});

describe('getTabIndexForKey', () => {
  it('moves with the arrows, stopping at the ends, and jumps with Home and End', () => {
    expect(getTabIndexForKey({ key: 'ArrowRight', currentIndex: 2, tabCount: 7 })).toBe(3);
    expect(getTabIndexForKey({ key: 'ArrowRight', currentIndex: 6, tabCount: 7 })).toBe(6);
    expect(getTabIndexForKey({ key: 'ArrowLeft', currentIndex: 0, tabCount: 7 })).toBe(0);
    expect(getTabIndexForKey({ key: 'Home', currentIndex: 4, tabCount: 7 })).toBe(0);
    expect(getTabIndexForKey({ key: 'End', currentIndex: 1, tabCount: 7 })).toBe(6);
    expect(getTabIndexForKey({ key: 'Enter', currentIndex: 1, tabCount: 7 })).toBeUndefined();
  });
});
