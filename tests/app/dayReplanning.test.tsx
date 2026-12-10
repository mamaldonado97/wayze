import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../src/shared/lib';
import { atLisbonTime } from '../fixtures/lisbonTrip';
import { openSavedLisbonTrip } from './lisbonTripSetup';

const LAST_DAY = '2026-12-13';
const JERONIMOS = 'Mosteiro dos Jerónimos';
const PASTEIS = 'Pastéis de Belém';
const TORRE = 'Torre de Belém (exterior)';
const STEP_MINUTES = 5;

afterEach(() => {
  vi.useRealTimers();
});

/** The last day of Lisbon at 11:30, in the middle of the LX Factory. */
async function openLastDayDuringLxFactory() {
  vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T11:30`) });
  const app = await openSavedLisbonTrip();
  await app.router.navigate(routes.day(app.tripId, LAST_DAY));
  await screen.findByRole('list', { name: 'Paradas del día' });
  return app;
}

async function openDelaySheet() {
  fireEvent.click(screen.getByRole('button', { name: 'Voy tarde' }));
  return within(await screen.findByRole('dialog', { name: '¿Cuánto retraso lleváis?' }));
}

async function readDayChanges(app: Awaited<ReturnType<typeof openSavedLisbonTrip>>) {
  const [storedTrip] = await app.dependencies.tripRepository.listTrips();
  return storedTrip?.dayChanges ?? {};
}

describe('Voy tarde', () => {
  it('moves the day when the delay fits, and undoes it from the toast', async () => {
    const app = await openLastDayDuringLxFactory();
    const sheet = await openDelaySheet();
    expect(sheet.getByText(/^Ahora: LX Factory/)).toBeInTheDocument();

    fireEvent.click(sheet.getByRole('button', { name: '30 min' }));
    expect(sheet.getByText('Todo cabe')).toBeInTheDocument();
    fireEvent.click(sheet.getByRole('button', { name: 'Ajustar el día' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Día ajustado');
    const changes = within(await screen.findByRole('region', { name: 'Cambios en este día' }));
    expect(changes.getByText('Retraso en LX Factory')).toBeInTheDocument();
    await waitFor(async () => {
      expect(Object.keys(await readDayChanges(app))).toEqual([LAST_DAY]);
    });

    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Cambios en este día' })).not.toBeInTheDocument();
    });
    expect(await readDayChanges(app)).toEqual({});
  });

  it('asks what to see on the way or skip when the delay misses the flight', async () => {
    const app = await openLastDayDuringLxFactory();
    const sheet = await openDelaySheet();
    fireEvent.click(sheet.getByRole('button', { name: '45 min' }));
    // 90 minutes: 45 more with the stepper.
    for (let step = 0; step < 45 / STEP_MINUTES; step += 1) {
      fireEvent.click(sheet.getByRole('button', { name: 'Cinco minutos más' }));
    }
    expect(sheet.getByText('No llegáis a la salida al aeropuerto')).toBeInTheDocument();
    fireEvent.click(sheet.getByRole('button', { name: 'Elegir qué ajustar' }));

    expect(await screen.findByRole('heading', { name: 'Ajustar itinerario' })).toBeInTheDocument();
    expect(
      screen.getByText('Faltan 7 min: elige qué parada ver de paso o saltar.', { exact: false }),
    ).toBeInTheDocument();
    // The monastery is off the route: it cannot be seen on the way.
    const jeronimos = within(screen.getByRole('group', { name: `Qué hacer con ${JERONIMOS}` }));
    expect(jeronimos.getByRole('button', { name: /^De paso/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ajustar igualmente' })).toBeInTheDocument();
    // A must-see can still be skipped, but the screen says what it is.
    fireEvent.click(jeronimos.getByRole('button', { name: /^Saltar/ }));
    expect(screen.getByText('Es uno de vuestros imprescindibles.')).toBeInTheDocument();
    fireEvent.click(jeronimos.getByRole('button', { name: /^Visitar/ }));
    expect(screen.queryByText('Es uno de vuestros imprescindibles.')).not.toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole('group', { name: `Qué hacer con ${PASTEIS}` })).getByRole('button', {
        name: /^De paso/,
      }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: `Qué hacer con ${TORRE}` })).getByRole('button', {
        name: /^Saltar/,
      }),
    );
    expect(screen.getByText(/^Con .* de margen\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar el día' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Día ajustado');
    const changes = within(await screen.findByRole('region', { name: 'Cambios en este día' }));
    const timeline = within(screen.getByRole('list', { name: 'Paradas del día' }));
    expect(timeline.queryByText(TORRE)).not.toBeInTheDocument();
    expect(timeline.getByText('De paso')).toBeInTheDocument();
    expect(timeline.getByText(/· ≈ /)).toBeInTheDocument();

    expect(changes.getByText('Retraso en LX Factory')).toBeInTheDocument();
    expect(changes.getByText('de paso')).toBeInTheDocument();
    fireEvent.click(changes.getByRole('button', { name: `Volver a añadir ${TORRE} al día` }));
    expect(await timeline.findByText(TORRE)).toBeInTheDocument();
    await waitFor(async () => {
      expect((await readDayChanges(app))[LAST_DAY]).toHaveLength(2);
    });
  });

  it('sits next to «Cómo llegar», which opens Google Maps to the next stop', async () => {
    await openLastDayDuringLxFactory();
    const directions = screen.getByRole('link', {
      name: 'Cómo llegar a Comida en Belém en Google Maps',
    });
    expect(directions).toHaveAttribute('href', expect.stringMatching(/&travelmode=transit$/));
    expect(directions).toHaveAttribute('target', '_blank');
  });

  it('is not offered on another day of the trip', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T11:30`) });
    const app = await openSavedLisbonTrip();
    await app.router.navigate(routes.day(app.tripId, '2026-12-12'));
    expect(await screen.findByText('sábado, 12 de diciembre')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voy tarde' })).not.toBeInTheDocument();
  });
});

async function openJeronimosEditor() {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
  const app = await openSavedLisbonTrip();
  await app.router.navigate(routes.reservations(app.tripId));
  fireEvent.click(
    await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
  );
  const editor = within(
    await screen.findByRole('form', {
      name: `Hora y nota de la reserva de ${JERONIMOS} (opcionales)`,
    }),
  );
  return { app, editor };
}

async function readBookings(app: Awaited<ReturnType<typeof openSavedLisbonTrip>>) {
  const [storedTrip] = await app.dependencies.tripRepository.listTrips();
  return storedTrip?.bookings;
}

describe('a booking at another time', () => {
  it('suggests the nearest slot, and previews a later time that fits before saving it', async () => {
    const { app, editor } = await openJeronimosEditor();
    // The monastery books by 30-minute slots: the one nearest to the plan is offered.
    expect(
      editor.getByText(
        'Se reserva por franjas de 30 min: la más cercana a lo planificado es a las 14:00.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(editor.getByRole('button', { name: 'Usar las 14:00' }));
    expect(editor.getByLabelText('Hora')).toHaveValue('14:00');
    expect(editor.queryByRole('button', { name: 'Usar las 14:00' })).not.toBeInTheDocument();

    // Half an hour later still fits: the day can be previewed before saving.
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:30' } });
    expect(editor.getByText('30 min más tarde de lo planificado.')).toBeInTheDocument();
    expect(editor.queryByText(/^Con esta hora no llegáis/)).not.toBeInTheDocument();
    fireEvent.click(editor.getByRole('link', { name: 'Ver cómo queda el día' }));

    expect(await screen.findByRole('heading', { name: 'Así quedaría el día' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Horas del día con la reserva' }));
    expect(rows.getByText('Reservado · 14:30')).toBeInTheDocument();
    expect(rows.getByText('antes 14:00')).toBeInTheDocument();
    // Nothing is saved until «Guardar reserva».
    await waitFor(async () => {
      expect(await readBookings(app)).toEqual({ L11: {} });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar reserva' }));
    expect(await screen.findByRole('heading', { name: 'Reservas', level: 1 })).toBeInTheDocument();
    await waitFor(async () => {
      expect(await readBookings(app)).toEqual({ L11: { time: '14:30' } });
    });
  });

  it('offers only «Ajustar itinerario» when the new time misses the flight', async () => {
    const { app, editor } = await openJeronimosEditor();
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '16:00' } });
    expect(
      editor.getByText(/^Con esta hora no llegáis a la salida al aeropuerto: faltan 47 min\./),
    ).toBeInTheDocument();
    expect(editor.queryByRole('button', { name: 'Listo' })).not.toBeInTheDocument();
    expect(editor.queryByRole('link', { name: 'Ver cómo queda el día' })).not.toBeInTheDocument();
    fireEvent.click(editor.getByRole('button', { name: 'Ajustar itinerario' }));

    expect(await screen.findByRole('heading', { name: 'Ajustar itinerario' })).toBeInTheDocument();
    await waitFor(async () => {
      expect(await readBookings(app)).toEqual({ L11: { time: '16:00' } });
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Usar la sugerencia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar el día' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Día ajustado');
    const changes = within(await screen.findByRole('region', { name: 'Cambios en este día' }));
    expect(changes.getByText(`${JERONIMOS} a las 16:00`)).toBeInTheDocument();
    expect(changes.queryByText(/^Retraso/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^No llegáis/ })).not.toBeInTheDocument();
  });
});

describe('a day that no longer reaches a fixed time', () => {
  it('warns above the stops and leads to «Ajustar itinerario» without any delay', async () => {
    const { app, editor } = await openJeronimosEditor();
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '16:00' } });
    fireEvent.click(editor.getByRole('button', { name: 'Ajustar itinerario' }));
    await screen.findByRole('heading', { name: 'Ajustar itinerario' });

    // Left without adjusting: the day keeps saying so.
    await app.router.navigate(routes.day(app.tripId, LAST_DAY));
    const warning = within(
      await screen.findByRole('region', { name: /^No llegáis a la salida al aeropuerto: faltan/ }),
    );
    fireEvent.click(warning.getByRole('link', { name: 'Ajustar itinerario' }));
    expect(await screen.findByRole('heading', { name: 'Ajustar itinerario' })).toBeInTheDocument();
    expect(screen.getAllByText('Por las horas fijas del día').length).toBeGreaterThan(0);
  });
});
