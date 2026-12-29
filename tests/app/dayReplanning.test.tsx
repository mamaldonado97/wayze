import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../src/shared/lib';
import {
  atLisbonTime,
  buildLisbonTextWithEarlyClosing,
  loadLisbonTrip,
} from '../fixtures/lisbonTrip';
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
  const [storedTrip] = (await app.dependencies.tripRepository.listTrips()).trips;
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
    fireEvent.click(sheet.getByRole('button', { name: 'Ajustar itinerario' }));

    expect(await screen.findByRole('heading', { name: 'Ajustar itinerario' })).toBeInTheDocument();
    expect(
      screen.getByText('Faltan 19 min: elige qué parada ver de paso o saltar.', { exact: false }),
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

  it('keeps the delay when leaving to choose another restaurant, only once', async () => {
    const secondDay = '2026-12-12';
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${secondDay}T18:30`) });
    const app = await openSavedLisbonTrip();
    const dinner = loadLisbonTrip()
      .itinerary.filter((stop) => stop.date === secondDay && stop.kind === 'meal')
      .at(-1);
    await app.router.navigate(routes.day(app.tripId, secondDay));
    const sheet = await openDelaySheet();
    fireEvent.click(sheet.getByRole('button', { name: '45 min' }));
    while (screen.queryByText(/^No llegáis a Cervejaria Ramiro/) === null) {
      fireEvent.click(sheet.getByRole('button', { name: 'Cinco minutos más' }));
    }
    fireEvent.click(sheet.getByRole('button', { name: 'Ajustar itinerario' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Elegir otro restaurante' }));

    expect(await screen.findByRole('heading', { name: dinner?.title ?? '' })).toBeInTheDocument();
    await waitFor(async () => {
      expect((await readDayChanges(app))[secondDay]).toMatchObject([
        { adjustments: [{ kind: 'delay' }] },
      ]);
    });

    // The phone's back gesture skips «Ajustar itinerario»: the delay is not offered again.
    await app.router.navigate(-1);
    expect(await screen.findByRole('list', { name: 'Paradas del día' })).toBeInTheDocument();
    await app.router.navigate(1);
    await screen.findByRole('heading', { name: dinner?.title ?? '' });
    fireEvent.click(await screen.findByRole('link', { name: 'Volver' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    await waitFor(async () => {
      expect(await readDayChanges(app)).toEqual({});
    });
  });

  it('sits next to «Cómo llegar», which opens Google Maps to the next stop', async () => {
    await openLastDayDuringLxFactory();
    // The card's button and the pin of the stop in the timeline.
    const links = screen.getAllByRole('link', {
      name: 'Cómo llegar a Comida en Belém en Google Maps',
    });
    expect(links).toHaveLength(2);
    for (const directions of links) {
      expect(directions).toHaveAttribute('href', expect.stringMatching(/&travelmode=transit$/));
      expect(directions).toHaveAttribute('target', '_blank');
    }
  });

  it('is not offered on another day of the trip', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T11:30`) });
    const app = await openSavedLisbonTrip();
    await app.router.navigate(routes.day(app.tripId, '2026-12-12'));
    expect(await screen.findByText('sábado, 12 de diciembre')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voy tarde' })).not.toBeInTheDocument();
  });
});

async function openJeronimosEditor(tripText?: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
  const app = await openSavedLisbonTrip(tripText);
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
  const [storedTrip] = (await app.dependencies.tripRepository.listTrips()).trips;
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

  describe.each([
    ['«Cambiar hora»', () => screen.getByRole('button', { name: 'Cambiar hora' })],
    ['the back arrow', () => screen.getByRole('link', { name: 'Volver' })],
  ])('left with %s', (_way, findWayBack) => {
    it('finds the pending card as it was before the preview', async () => {
      const { app, editor } = await openJeronimosEditor();
      fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:30' } });
      fireEvent.change(editor.getByLabelText('Nota'), { target: { value: 'Código 1234' } });
      fireEvent.click(editor.getByRole('link', { name: 'Ver cómo queda el día' }));
      await screen.findByRole('heading', { name: 'Así quedaría el día' });
      fireEvent.click(findWayBack());

      const pending = within(await screen.findByRole('list', { name: 'Pendientes' }));
      expect(pending.getByLabelText('Hora')).toHaveValue('14:30');
      expect(pending.getByLabelText('Nota')).toHaveValue('Código 1234');
      expect(pending.getByRole('link', { name: 'Ver cómo queda el día' })).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Hechas' })).not.toBeInTheDocument();
      expect(await readBookings(app)).toEqual({ L11: {} });

      // Saved from the preview, going back does not open the card again.
      fireEvent.click(pending.getByRole('link', { name: 'Ver cómo queda el día' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Guardar reserva' }));
      await screen.findByRole('list', { name: 'Hechas' });
      await app.router.navigate(-1);
      expect(await screen.findByRole('list', { name: 'Hechas' })).toBeInTheDocument();
      expect(screen.queryByLabelText('Hora')).not.toBeInTheDocument();
    });
  });

  it('goes back to the editor of a booking already done with the new time', async () => {
    const { editor } = await openJeronimosEditor();
    fireEvent.click(editor.getByRole('button', { name: 'Listo' }));
    const booked = within(await screen.findByRole('list', { name: 'Hechas' }));
    fireEvent.click(booked.getByRole('button', { name: `Añadir hora o nota a ${JERONIMOS}` }));
    fireEvent.change(booked.getByLabelText('Hora'), { target: { value: '14:30' } });
    fireEvent.click(booked.getByRole('link', { name: 'Ver cómo queda el día' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar hora' }));

    const bookedAgain = within(await screen.findByRole('list', { name: 'Hechas' }));
    expect(bookedAgain.getByLabelText('Hora')).toHaveValue('14:30');
    expect(bookedAgain.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
  });

  it('warns that the place is closed at the booked time, everywhere it shows', async () => {
    // Planned from 14:00 to 15:20; at 14:30 it would end at 15:50.
    const { app, editor } = await openJeronimosEditor(
      buildLisbonTextWithEarlyClosing('L11', '09:30-15:30'),
    );
    const closedText =
      'Con esta hora no cabe en su horario de ese día (09:30–15:30). Comprueba la reserva.';
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:10' } });
    expect(editor.queryByText(closedText)).not.toBeInTheDocument();
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:30' } });
    expect(editor.getByText(closedText)).toBeInTheDocument();

    fireEvent.click(editor.getByRole('link', { name: 'Ver cómo queda el día' }));
    const warning = `${JERONIMOS} estará cerrado a la nueva hora.`;
    expect(await screen.findByText(warning)).toBeInTheDocument();
    // It is what is being booked: taking it off makes no sense.
    expect(
      screen.queryByRole('button', { name: `Quitar ${JERONIMOS} del itinerario` }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar reserva' }));
    await screen.findByRole('list', { name: 'Hechas' });
    await app.router.navigate(routes.day(app.tripId, LAST_DAY));
    expect(await screen.findByText(warning)).toBeInTheDocument();
  });

  it('takes a visit that would be closed off the day when the booking is saved', async () => {
    const { app, editor } = await openJeronimosEditor(buildLisbonTextWithEarlyClosing());
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:30' } });
    fireEvent.click(editor.getByRole('link', { name: 'Ver cómo queda el día' }));
    const removeName = `Quitar ${PASTEIS} del itinerario`;
    fireEvent.click(await screen.findByRole('button', { name: removeName }));
    expect(screen.getByText(`${PASTEIS}: se quita del día`)).toBeInTheDocument();
    expect(await readDayChanges(app)).toEqual({});

    fireEvent.click(screen.getByRole('button', { name: `No quitar ${PASTEIS} del día` }));
    fireEvent.click(screen.getByRole('button', { name: removeName }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar reserva' }));
    await waitFor(async () => {
      expect(await readBookings(app)).toEqual({ L11: { time: '14:30' } });
      expect((await readDayChanges(app))[LAST_DAY]).toHaveLength(1);
    });

    await app.router.navigate(routes.day(app.tripId, LAST_DAY));
    const timeline = within(await screen.findByRole('list', { name: 'Paradas del día' }));
    expect(timeline.queryByText(PASTEIS)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Volver a añadir ${PASTEIS} al día` }),
    ).toBeInTheDocument();
  });

  it('offers on the day to take off a visit it leaves closed', async () => {
    const { app, editor } = await openJeronimosEditor(buildLisbonTextWithEarlyClosing());
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '14:30' } });
    fireEvent.click(editor.getByRole('button', { name: 'Listo' }));
    await app.router.navigate(routes.day(app.tripId, LAST_DAY));
    fireEvent.click(
      await screen.findByRole('button', { name: `Quitar ${PASTEIS} del itinerario` }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent('Día ajustado');
    const timeline = within(screen.getByRole('list', { name: 'Paradas del día' }));
    await waitFor(() => {
      expect(timeline.queryByText(PASTEIS)).not.toBeInTheDocument();
    });
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Deshacer' }));
    expect(await timeline.findByText(PASTEIS)).toBeInTheDocument();
  });

  it('offers only «Ajustar itinerario» when the new time misses the flight', async () => {
    const { app, editor } = await openJeronimosEditor();
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '16:00' } });
    expect(
      editor.getByText(/^Con esta hora no llegáis a la salida al aeropuerto: faltan 59 min\./),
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
  it('shows what can be done at once when there are no visits to skip', async () => {
    const { app, editor } = await openJeronimosEditor();
    // Half an hour after lunch starts: the LX Factory and the breakfast are out of reach to help.
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '13:40' } });
    fireEvent.click(editor.getByRole('button', { name: 'Ajustar itinerario' }));
    await app.router.navigate(
      routes.adjustItinerary(app.tripId, { date: LAST_DAY, fromStopId: '3-2', minutes: 0 }),
    );

    expect(
      await screen.findByText(/no hay paradas que saltar, pero se puede acortar una comida/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^Paradas hasta/ })).not.toBeInTheDocument();
    expect(screen.getByText('Qué podéis hacer').closest('details')).toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Acortar Comida en Belém a 45 min' }));
    expect(screen.getByRole('button', { name: 'Ajustar el día' })).toBeInTheDocument();
  });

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

  it('stops warning once the day is over: nothing is left to adjust', async () => {
    const { app, editor } = await openJeronimosEditor();
    fireEvent.change(editor.getByLabelText('Hora'), { target: { value: '16:00' } });
    fireEvent.click(editor.getByRole('button', { name: 'Ajustar itinerario' }));
    await screen.findByRole('heading', { name: 'Ajustar itinerario' });

    vi.setSystemTime(atLisbonTime('2026-12-14T10:00'));
    await app.router.navigate(routes.day(app.tripId, LAST_DAY));
    await screen.findByRole('list', { name: 'Paradas del día' });
    expect(screen.queryByRole('region', { name: /^No llegáis/ })).not.toBeInTheDocument();
  });
});
