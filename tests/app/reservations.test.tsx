import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANA, createFakeAccountServices, FakeAccountSession, LUIS } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { lisbonText } from '../fixtures/lisbonTrip';
import { openSavedLisbonTrip } from './lisbonTripSetup';
import { renderApp } from './renderApp';

const TRIP_ID = 'ana-trip';
const JERONIMOS = 'Mosteiro dos Jerónimos';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
});

afterEach(() => {
  vi.useRealTimers();
});

function getBottomNav() {
  return within(screen.getByRole('navigation', { name: 'Secciones del viaje' }));
}

function getList(name: 'Pendientes' | 'Hechas') {
  return within(screen.getByRole('list', { name }));
}

function renderSharedTrip(role: 'reader' | 'writer', path: string) {
  const cloud = new FakeCloud();
  cloud.addTrip(TRIP_ID, newCloudTrip(ANA, lisbonText));
  cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, role));
  const session = new FakeAccountSession({ status: 'signedIn', user: LUIS });
  const { services } = createFakeAccountServices({ session, cloud });
  renderApp(path, { accountServices: services });
  return cloud;
}

describe('the Reservas tab', () => {
  it('counts the pending ones on the tab, and hides the count at zero', async () => {
    await openSavedLisbonTrip();
    expect(getBottomNav().getByRole('link', { name: 'Reservas, 1 pendiente' })).toHaveTextContent(
      '1',
    );

    fireEvent.click(getBottomNav().getByRole('link', { name: 'Reservas, 1 pendiente' }));
    fireEvent.click(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    );

    await waitFor(() => {
      expect(getBottomNav().getByRole('link', { name: 'Reservas' })).not.toHaveTextContent(/\d/);
    });
  });

  it('shows what, when and how much, and marks it in place, with an optional time and note', async () => {
    const { dependencies } = await openSavedLisbonTrip();
    fireEvent.click(getBottomNav().getByRole('link', { name: /^Reservas/ }));
    expect(await screen.findByRole('heading', { name: 'Reservas', level: 1 })).toBeInTheDocument();

    const pending = getList('Pendientes');
    expect(pending.getByRole('link', { name: JERONIMOS })).toBeInTheDocument();
    expect(pending.getByText('dom, 13 dic · 14:00')).toBeInTheDocument();
    expect(pending.getByText(/^18\s€ por persona$/)).toBeInTheDocument();
    expect(screen.getByText('Todavía no has marcado ninguna como reservada.')).toBeInTheDocument();

    // One tap saves it; the card stays where it is, with the optional time and note.
    fireEvent.click(pending.getByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }));
    const editor = await pending.findByRole('form', {
      name: `Hora y nota de la reserva de ${JERONIMOS} (opcionales)`,
    });
    expect(pending.getByText('Reservado')).toBeInTheDocument();
    // «Ninguna reservada» would contradict the card just marked above.
    expect(
      screen.queryByText('Todavía no has marcado ninguna como reservada.'),
    ).not.toBeInTheDocument();
    await waitFor(async () => {
      expect((await dependencies.tripRepository.listTrips()).trips[0]?.bookings).toEqual({
        L11: {},
      });
    });
    expect(getBottomNav().getByRole('link', { name: 'Reservas' })).not.toHaveTextContent(/\d/);

    fireEvent.change(within(editor).getByLabelText('Hora'), { target: { value: '14:30' } });
    fireEvent.change(within(editor).getByLabelText('Nota'), { target: { value: 'Código 1234' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Listo' }));

    // Finished, it moves to Hechas.
    expect(await screen.findByText('Todo reservado.')).toBeInTheDocument();
    const booked = getList('Hechas');
    // Once booked, it says when it is booked for.
    expect(await booked.findByText('dom, 13 dic · 14:30')).toBeInTheDocument();
    expect(booked.getByText('Reservado')).toBeInTheDocument();
    expect(booked.getByText('Código 1234')).toBeInTheDocument();
    await waitFor(async () => {
      expect((await dependencies.tripRepository.listTrips()).trips[0]?.bookings).toEqual({
        L11: { time: '14:30', note: 'Código 1234' },
      });
    });

    // Changing it later opens the same fields in its card.
    fireEvent.click(
      booked.getByRole('button', { name: `Cambiar la hora o la nota de ${JERONIMOS}` }),
    );
    expect(booked.getByLabelText('Hora')).toHaveValue('14:30');
    fireEvent.click(booked.getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(booked.getByRole('button', { name: `Desmarcar ${JERONIMOS} como reservado` }));
    expect(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    ).toBeInTheDocument();
  });

  it('can be undone right after marking it', async () => {
    const { dependencies } = await openSavedLisbonTrip();
    fireEvent.click(getBottomNav().getByRole('link', { name: /^Reservas/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));

    expect(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    ).toBeInTheDocument();
    await waitFor(async () => {
      expect((await dependencies.tripRepository.listTrips()).trips[0]?.bookings).toEqual({});
    });
    expect(getBottomNav().getByRole('link', { name: 'Reservas, 1 pendiente' })).toBeInTheDocument();
  });

  it('shows on the day whether the stop is booked', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 3/ }));
    const stop = (await screen.findByText(JERONIMOS)).closest('li');
    expect(within(stop as HTMLElement).getByText('Sin reservar')).toBeInTheDocument();

    fireEvent.click(getBottomNav().getByRole('link', { name: /^Reservas/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    );
    fireEvent.change(await screen.findByLabelText('Hora'), { target: { value: '14:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    await screen.findByText('Todo reservado.');

    fireEvent.click(getBottomNav().getByRole('link', { name: 'Día' }));
    fireEvent.click(await screen.findByRole('tab', { name: /Día 3/ }));
    const bookedStop = (await screen.findByText(JERONIMOS)).closest('li');
    expect(within(bookedStop as HTMLElement).getByText('Reservado · 14:00')).toBeInTheDocument();
  });

  it('stops counting booked ones in "Mis viajes"', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(getBottomNav().getByRole('link', { name: /^Reservas/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Listo' }));
    await screen.findByText('Todo reservado.');
    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    await screen.findByRole('heading', { name: 'Mis viajes' });
    await waitFor(() => {
      expect(screen.queryByText(/por reservar/)).not.toBeInTheDocument();
    });
  });
});

describe('reservations on a shared trip', () => {
  it('are the same for everyone, and someone who can only look cannot change them', async () => {
    const cloud = new FakeCloud();
    cloud.addTrip(TRIP_ID, newCloudTrip(ANA, lisbonText));
    cloud.changeElsewhere(TRIP_ID, (trip) => {
      trip.members.set(LUIS.email, 'reader');
      trip.bookings = { L11: { time: '14:00' } };
    });
    const session = new FakeAccountSession({ status: 'signedIn', user: LUIS });
    const { services } = createFakeAccountServices({ session, cloud });
    renderApp(`/viaje/${TRIP_ID}/reservas`, { accountServices: services });

    expect(await screen.findByText('dom, 13 dic · 14:00')).toBeInTheDocument();
    expect(screen.getByText('Reservado')).toBeInTheDocument();
    expect(screen.getByText(/Solo puedes ver este viaje/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Desmarcar|Marcar/ })).not.toBeInTheDocument();
  });

  it('can be marked by a writer for everyone', async () => {
    const cloud = renderSharedTrip('writer', `/viaje/${TRIP_ID}/reservas`);
    fireEvent.click(
      await screen.findByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }),
    );
    await waitFor(() => {
      expect(cloud.trips.get(TRIP_ID)?.bookings).toEqual({ L11: {} });
    });
  });
});
