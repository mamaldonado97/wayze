import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuButton, MenuItem } from './MenuButton';

const onDelete = vi.fn();

beforeEach(() => {
  onDelete.mockReset();
  render(
    <>
      <MenuButton label="Opciones" trigger="⋮">
        {(close) => (
          <MenuItem
            onClick={() => {
              close();
              onDelete();
            }}
          >
            Borrar
          </MenuItem>
        )}
      </MenuButton>
      <button type="button">Otro</button>
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Opciones' }));
});

function expectClosed() {
  expect(screen.queryByRole('button', { name: 'Borrar' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Opciones' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
}

describe('MenuButton', () => {
  it('runs the chosen option and closes', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    expect(onDelete).toHaveBeenCalledOnce();
    expectClosed();
  });

  it('closes with Escape and gives the focus back to its button', () => {
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expectClosed();
    expect(screen.getByRole('button', { name: 'Opciones' })).toHaveFocus();
  });

  it('closes when something else is tapped or focused, not when its own options are', () => {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Borrar' }));
    expect(screen.getByRole('button', { name: 'Borrar' })).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Otro' }));
    expectClosed();

    fireEvent.click(screen.getByRole('button', { name: 'Opciones' }));
    screen.getByRole('button', { name: 'Otro' }).focus();
    fireEvent.focusIn(screen.getByRole('button', { name: 'Otro' }));
    expectClosed();
  });
});
