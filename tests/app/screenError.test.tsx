import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ANA, createFakeAccountServices, FakeAccountSession } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { lisbonText } from '../fixtures/lisbonTrip';
import { renderApp } from './renderApp';

function BrokenScreen(): never {
  throw new Error('broken screen');
}

vi.mock('../../src/features/summary', () => ({ SummaryScreen: BrokenScreen }));
vi.mock('../../src/features/planner', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PlannerScreen: BrokenScreen,
}));

beforeEach(() => {
  // React and the router log the error, which is what is being tested.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it('explains a broken screen in Spanish and leads back home', async () => {
  renderApp('/nuevo-viaje');
  expect(await screen.findByText('Esta pantalla ha fallado')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Ir a Mis viajes' }));
  expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
});

it('keeps the navigation of the trip when one of its screens breaks', async () => {
  const cloud = new FakeCloud();
  cloud.addTrip('ana-trip', newCloudTrip(ANA, lisbonText));
  const session = new FakeAccountSession({ status: 'signedIn', user: ANA });
  const { services } = createFakeAccountServices({ session, cloud });
  renderApp('/viaje/ana-trip/resumen', { accountServices: services });
  expect(await screen.findByText('Esta pantalla ha fallado')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Día' }));
  expect(await screen.findByRole('heading', { name: 'Lisboa', level: 1 })).toBeInTheDocument();
});
