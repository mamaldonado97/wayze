import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildTripDocumentText } from '../../src/features/import';
import { loadV4Plan, loadV4RequestValue, type JsonObject } from '../fixtures/v4Fixture';
import { openSavedLisbonTrip } from './lisbonTripSetup';

async function openSummaryIn(tripChanges: JsonObject) {
  const plan = loadV4Plan();
  await openSavedLisbonTrip(
    buildTripDocumentText({
      request: loadV4RequestValue(),
      plan: { ...plan, viaje: { ...(plan.viaje as JsonObject), ...tripChanges } },
    }),
  );
  fireEvent.click(screen.getByRole('link', { name: 'Resumen' }));
  await screen.findByText('Sin vuelos ni alojamiento.');
}

describe('the exchange rate in the summary', () => {
  it('is added by hand when the plan has none, and then corrected', async () => {
    await openSummaryIn({ moneda: 'CZK' });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir tipo de cambio' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tipo de cambio' });
    const input = within(dialog).getByLabelText('Cuántos CZK son 1 €');
    fireEvent.change(input, { target: { value: 'nada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('mayor que cero');
    fireEvent.change(input, { target: { value: '24,85' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('1 € ≈ 24,85 CZK')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(await screen.findByLabelText('Cuántos CZK son 1 €')).toHaveValue('24,85');
  });

  it('is not mentioned in a trip in euros', async () => {
    await openSummaryIn({});
    expect(screen.queryByRole('button', { name: /tipo de cambio/i })).not.toBeInTheDocument();
  });
});
