import { fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { parseStoredTrip } from '../../src/features/import';
import type { AccountServices } from '../../src/infrastructure/firebase';
import { createTripRepository } from '../../src/infrastructure/storage';
import { routes } from '../../src/shared/lib';
import { lisbonText } from '../fixtures/lisbonTrip';
import { loadV4Plan } from '../fixtures/v4Fixture';
import { createTestDatabase, renderApp } from './renderApp';

function typeInto(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** Fills the planner form with the Lisbon trip of the fixtures. */
export async function fillLisbonForm(): Promise<void> {
  await screen.findByRole('heading', { name: 'Datos del viaje' });
  typeInto('Destino', 'Lisboa');
  typeInto('Primer día', '2026-12-11');
  typeInto('Último día', '2026-12-13');
  typeInto('Hora de llegada', '23:55');
  typeInto('Aeropuerto de llegada', 'Aeropuerto Humberto Delgado (LIS)');
  typeInto('Hora del vuelo de vuelta', '21:45');
  typeInto('Aeropuerto de salida', 'Aeropuerto Humberto Delgado (LIS)');
  typeInto('Dirección del alojamiento', 'Rua Martim Vaz 80, Lisboa');
  fireEvent.change(screen.getByLabelText('Ritmo'), { target: { value: 'active' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /11 dic/i }));
}

/** From the form to the answer step of the planner. */
export async function reachAnswerStep(): Promise<void> {
  await fillLisbonForm();
  fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
  await screen.findByRole('heading', { name: 'Prompt para tu IA' });
  fireEvent.click(screen.getByRole('button', { name: 'Introducir la respuesta' }));
  await screen.findByRole('heading', { name: 'Respuesta de la IA' });
}

export async function pasteAnswer(answer: unknown): Promise<void> {
  // The box asks for the answer, or for the correction once one was generated.
  fireEvent.change(await screen.findByRole('textbox', { name: /^Pega aquí/ }), {
    target: { value: typeof answer === 'string' ? answer : JSON.stringify(answer, null, 2) },
  });
}

/** Plans the Lisbon trip through the planner screens and saves it; ends on the trip's first day. */
export async function planLisbonTrip(options: { readonly accountServices?: AccountServices } = {}) {
  const app = renderApp(routes.planTrip(), options);
  await reachAnswerStep();
  await pasteAnswer(loadV4Plan());
  expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar viaje' }));
  await screen.findByRole('heading', { name: 'Lisboa' });
  return app;
}

/**
 * Opens the Lisbon trip, guide included, already saved on this device: the
 * starting point of the screens that show a trip.
 */
export async function openSavedLisbonTrip(tripText: string = lisbonText) {
  const database = createTestDatabase();
  const saved = await createTripRepository({ database, parseTrip: parseStoredTrip }).saveTrip(
    tripText,
  );
  if (!saved.ok) {
    throw new Error(`The Lisbon fixture could not be saved: ${saved.error}`);
  }
  const app = renderApp(routes.trip(saved.value.tripId), { database });
  await screen.findByRole('heading', { name: 'Lisboa' });
  return { ...app, tripId: saved.value.tripId };
}
