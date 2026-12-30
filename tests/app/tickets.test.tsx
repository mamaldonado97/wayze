import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TicketWithContent } from '../../src/domain/trip';
import { parseStoredTrip } from '../../src/features/import';
import { createTripRepository } from '../../src/infrastructure/storage';
import { routes } from '../../src/shared/lib';
import { ANA, createFakeAccountServices, FakeAccountSession, LUIS } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { lisbonText } from '../fixtures/lisbonTrip';
import { createTestDatabase, renderApp } from './renderApp';

const TRIP_ID = 'ana-trip';
const JERONIMOS = 'Mosteiro dos Jerónimos';
const ADD_LABEL = `Añadir entrada en PDF a ${JERONIMOS}`;
const PDF = '%PDF-1.7 entrada';

const storedTicket: TicketWithContent = {
  ticket: {
    ticketId: 'ticket-1',
    reservationId: 'L11',
    name: 'jeronimos.pdf',
    sizeBytes: PDF.length,
    addedAt: '2026-11-29T10:00:00.000Z',
  },
  content: new TextEncoder().encode(PDF),
};

beforeEach(() => {
  // jsdom has neither.
  URL.createObjectURL = vi.fn(() => 'blob:ticket');
  URL.revokeObjectURL = vi.fn();
});

async function openDeviceReservations(options: { readonly isBooked: boolean }) {
  const database = createTestDatabase();
  const repository = createTripRepository({ database, parseTrip: parseStoredTrip });
  const saved = await repository.saveTrip(lisbonText);
  if (!saved.ok) {
    throw new Error(saved.error);
  }
  const { tripId } = saved.value;
  if (options.isBooked) {
    const booking = { time: undefined, note: undefined };
    await repository.setBooking({ tripId, reservationId: 'L11', booking });
  }
  renderApp(routes.reservations(tripId), { database });
  await screen.findByRole('heading', { name: 'Reservas', level: 1 });
  return { repository, tripId };
}

function renderCloudReservations(role: 'reader' | 'writer') {
  const cloud = new FakeCloud();
  cloud.addTrip(TRIP_ID, newCloudTrip(ANA, lisbonText));
  cloud.changeElsewhere(TRIP_ID, (trip) => {
    trip.members.set(LUIS.email, role);
    trip.bookings = { L11: {} };
  });
  const session = new FakeAccountSession({ status: 'signedIn', user: LUIS });
  const { services } = createFakeAccountServices({ session, cloud });
  renderApp(routes.reservations(TRIP_ID), { accountServices: services });
  return cloud;
}

function chooseFiles(...files: File[]) {
  const input = document.querySelector('input[type="file"]');
  if (input === null) {
    throw new Error('There is no file input');
  }
  fireEvent.change(input, { target: { files } });
}

describe('the tickets of a reservation', () => {
  it('are added to a booked one, opened and removed', async () => {
    const { repository, tripId } = await openDeviceReservations({ isBooked: true });
    await screen.findByRole('button', { name: ADD_LABEL });
    chooseFiles(new File([PDF], 'ana.pdf'), new File([PDF], 'luis.pdf'));

    const list = within(await screen.findByRole('list', { name: `Entradas de ${JERONIMOS}` }));
    expect(await list.findByRole('button', { name: 'Abrir luis.pdf' })).toBeInTheDocument();
    const openTab = vi.spyOn(window, 'open').mockReturnValue(window);
    fireEvent.click(await list.findByRole('button', { name: 'Abrir ana.pdf' }));
    expect(openTab).toHaveBeenCalledWith('blob:ticket', '_blank');

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(list.getByRole('button', { name: 'Borrar ana.pdf' }));
    expect(await repository.tickets.listTickets(tripId)).toHaveLength(2);
    confirm.mockReturnValue(true);
    fireEvent.click(list.getByRole('button', { name: 'Borrar ana.pdf' }));
    await waitFor(() => {
      expect(list.queryByRole('button', { name: 'Abrir ana.pdf' })).not.toBeInTheDocument();
    });
    expect(list.getByRole('button', { name: 'Abrir luis.pdf' })).toBeInTheDocument();
  });

  it('must be PDFs: the others are named, and the good ones kept', async () => {
    await openDeviceReservations({ isBooked: true });
    await screen.findByRole('button', { name: ADD_LABEL });
    chooseFiles(new File(['<html>'], 'falsa.pdf'), new File([PDF], 'buena.pdf'));
    expect(await screen.findByRole('alert')).toHaveTextContent('«falsa.pdf» no es un PDF.');
    expect(await screen.findByRole('button', { name: 'Abrir buena.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir falsa.pdf' })).not.toBeInTheDocument();
  });

  it('can be added right after marking it, and stay in sight if it is unmarked', async () => {
    await openDeviceReservations({ isBooked: false });
    const mark = { name: `Marcar ${JERONIMOS} como reservado` };
    const markButton = await screen.findByRole('button', mark);
    expect(screen.queryByRole('button', { name: ADD_LABEL })).not.toBeInTheDocument();
    fireEvent.click(markButton);
    await screen.findByRole('button', { name: ADD_LABEL });
    chooseFiles(new File([PDF], 'ana.pdf'));
    await screen.findByRole('button', { name: 'Abrir ana.pdf' });

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await screen.findByRole('button', mark);
    expect(await screen.findByRole('button', { name: 'Abrir ana.pdf' })).toBeInTheDocument();
  });

  it('open the sheet to share them when the tab is refused', async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { canShare: () => true, share });
    try {
      await openDeviceReservations({ isBooked: true });
      await screen.findByRole('button', { name: ADD_LABEL });
      chooseFiles(new File([PDF], 'ana.pdf'));
      vi.spyOn(window, 'open').mockReturnValue(null);
      fireEvent.click(await screen.findByRole('button', { name: 'Abrir ana.pdf' }));
      expect(share).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Compartir o guardar ana.pdf' }));
      expect(share).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(navigator, 'canShare');
      Reflect.deleteProperty(navigator, 'share');
    }
  });
});

describe('the tickets of a shared trip', () => {
  it('appear as soon as someone else adds them; a reader opens them and nothing else', async () => {
    const cloud = renderCloudReservations('reader');
    await screen.findByText('Reservado');
    cloud.setTickets(TRIP_ID, [storedTicket]);
    expect(await screen.findByRole('button', { name: 'Abrir jeronimos.pdf' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^Borrar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ADD_LABEL })).not.toBeInTheDocument();
  });

  it('are added for everyone by a writer, who is told so', async () => {
    const cloud = renderCloudReservations('writer');
    await screen.findByRole('button', { name: ADD_LABEL });
    expect(screen.getByText(/las ve todo el que tenga acceso al viaje/)).toBeInTheDocument();
    chooseFiles(new File([PDF], 'luis.pdf'));
    await waitFor(() => {
      expect(cloud.tickets.get(TRIP_ID)).toMatchObject([
        { ticket: { name: 'luis.pdf', reservationId: 'L11' } },
      ]);
    });
  });

  it('go to the account with a trip of this device', async () => {
    const database = createTestDatabase();
    const device = createTripRepository({ database, parseTrip: parseStoredTrip });
    const saved = await device.saveTrip(lisbonText);
    const tripId = saved.ok ? saved.value.tripId : '';
    await device.tickets.addTicket({ tripId, ...storedTicket });
    const session = new FakeAccountSession({ status: 'signedIn', user: ANA });
    const { services, cloud } = createFakeAccountServices({ session });
    renderApp(routes.home(), { database, accountServices: services });

    fireEvent.click(await screen.findByRole('button', { name: 'Subir a mi cuenta' }));
    await waitFor(async () => {
      expect(await device.tickets.listTickets(tripId)).toEqual([]);
    });
    expect(cloud.tickets.get(tripId)?.map(({ ticket }) => ticket)).toEqual([storedTicket.ticket]);
  });
});
