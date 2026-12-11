import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ScrollRow } from './ScrollRow';

afterEach(() => {
  vi.restoreAllMocks();
});

it('fades the sides with items out of sight as it scrolls', () => {
  // jsdom has no layout: 700px of items in a row that shows 300px of them.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(700);
  render(
    <ScrollRow>
      <p>Día</p>
    </ScrollRow>,
  );
  const row = screen.getByText('Día').parentElement as HTMLElement;
  expect(row.parentElement?.className).not.toMatch(/tabRowHiddenStart/);
  expect(row.parentElement?.className).toMatch(/tabRowHiddenEnd/);

  fireEvent.scroll(row, { target: { scrollLeft: 400 } });
  expect(row.parentElement?.className).toMatch(/tabRowHiddenStart/);
  expect(row.parentElement?.className).not.toMatch(/tabRowHiddenEnd/);
});
