import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

// jsdom has no layout: 900px of content in a sheet that shows 300px of it.
function renderTallSheet() {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900);
  return renderSheet();
}

function renderSheet() {
  render(
    <BottomSheet title="Avisos" closeLabel="Cerrar" onClose={vi.fn()}>
      <p>Contenido</p>
    </BottomSheet>,
  );
  const body = screen.getByText('Contenido').parentElement as HTMLElement;
  return { body, frame: body.parentElement as HTMLElement };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BottomSheet', () => {
  it('fades the edges with content out of sight as it scrolls', () => {
    const { body, frame } = renderTallSheet();
    expect(frame.className).not.toMatch(/bodyHiddenStart/);
    expect(frame.className).toMatch(/bodyHiddenEnd/);

    fireEvent.scroll(body, { target: { scrollTop: 200 } });
    expect(frame.className).toMatch(/bodyHiddenStart/);
    expect(frame.className).toMatch(/bodyHiddenEnd/);

    fireEvent.scroll(body, { target: { scrollTop: 600 } });
    expect(frame.className).toMatch(/bodyHiddenStart/);
    expect(frame.className).not.toMatch(/bodyHiddenEnd/);
  });

  it('fades nothing when everything fits', () => {
    expect(renderSheet().frame.className).not.toMatch(/bodyHidden/);
  });
});
