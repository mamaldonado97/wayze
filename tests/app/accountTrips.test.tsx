import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayChange } from '../../src/domain/replanning';
import type { IsoDate } from '../../src/domain/schedule';
import { getStopId } from '../../src/domain/trip';
import { parseStoredTrip } from '../../src/features/import';
import { createTripRepository, type EasyTravelDatabase } from '../../src/infrastructure/storage';
import { ANA, createFakeAccountServices, FakeAccountSession, LUIS } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { lisbonText, loadLisbonTrip } from '../fixtures/lisbonTrip';
import { planLisbonTrip } from './lisbonTripSetup';
import { createTestDatabase, renderApp } from './renderApp';
import { stopLinkName } from './stopLink';

const parseTrip = parseStoredTrip;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function signedInAs(user: typeof ANA, cloud = new FakeCloud()) {
  const session = new FakeAccountSession({ status: 'signedIn', user });
  return { ...createFakeAccountServices({ session, cloud }), session };
}

function findBreakfastStopId(): string {
  const breakfast = loadLisbonTrip().itinerary.find(
    (stop) => stop.title === 'Desayuno en Martim Moniz',
  );
  if (breakfast === undefined) {
    throw new Error('The Lisbon fixture has no breakfast in Martim Moniz');
  }
  return getStopId(breakfast);
}

async function openTripOptions() {
  fireEvent.click(await screen.findByRole('button', { name: 'Opciones del viaje a Lisboa' }));
}

async function openAccountMenu() {
  fireEvent.click(await screen.findByRole('button', { name: /^Tu cuenta: / }));
}

async function saveDeviceTrip(database: EasyTravelDatabase) {
  const device = createTripRepository({ database, parseTrip });
  const saved = await device.saveTrip(lisbonText);
  if (!saved.ok) {
    throw new Error(saved.error);
  }
  return { device, tripId: saved.value.tripId };
}

describe('trips in the account', () => {
  it('saves a planned trip in the account', async () => {
    const { services, cloud } = signedInAs(ANA);
    await planLisbonTrip({ accountServices: services });

    expect([...cloud.trips.values()].map((trip) => trip.ownerEmail)).toEqual([ANA.email]);
    fireEvent.click(screen.getAllByRole('link', { name: 'Volver' })[0] as HTMLElement);
    expect(await screen.findByRole('article')).toHaveTextContent('Lisboa');
  });

  it('shows each account only its own trips and those shared with it', async () => {
    const cloud = new FakeCloud();
    cloud.addTrip('ana-trip', newCloudTrip(ANA, lisbonText));
    const { services, session } = signedInAs(LUIS, cloud);
    renderApp('/', { accountServices: services });
    expect(await screen.findByRole('heading', { name: '¿Adónde vamos?' })).toBeInTheDocument();

    cloud.changeElsewhere('ana-trip', (trip) => trip.members.set(LUIS.email, 'reader'));
    act(() => {
      session.setState({ status: 'signedIn', user: ANA });
    });
    expect(await screen.findByRole('article')).toHaveTextContent('Lisboa');
    act(() => {
      session.setState({ status: 'signedIn', user: LUIS });
    });
    expect(await screen.findByText('Compartido contigo')).toBeInTheDocument();
  });

  it('lets someone leave a trip shared with them, which stays with its owner', async () => {
    const cloud = new FakeCloud();
    cloud.addTrip('ana-trip', newCloudTrip(ANA, lisbonText));
    cloud.changeElsewhere('ana-trip', (trip) => trip.members.set(LUIS.email, 'writer'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { services } = signedInAs(LUIS, cloud);
    renderApp('/', { accountServices: services });

    await openTripOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Dejar el viaje a Lisboa' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('quien lo compartió'));
    expect(await screen.findByRole('heading', { name: '¿Adónde vamos?' })).toBeInTheDocument();
    expect(cloud.trips.has('ana-trip')).toBe(true);
    expect(cloud.trips.get('ana-trip')?.members.has(LUIS.email)).toBe(false);
  });

  it('shows changes made elsewhere while the trip is open', async () => {
    const cloud = new FakeCloud();
    cloud.addTrip('ana-trip', newCloudTrip(ANA, lisbonText));
    const { services } = signedInAs(ANA, cloud);
    renderApp('/viaje/ana-trip/dia/2026-12-12', { accountServices: services });
    const breakfast = await screen.findByRole('link', {
      name: stopLinkName('Desayuno en Martim Moniz'),
    });
    expect(within(breakfast).getByText('Elegido: Continental')).toBeInTheDocument();

    act(() => {
      cloud.changeElsewhere('ana-trip', (trip) => {
        trip.mealSelections[findBreakfastStopId()] = 'R02';
      });
    });
    await waitFor(() => {
      expect(
        within(
          screen.getByRole('link', { name: stopLinkName('Desayuno en Martim Moniz') }),
        ).getByText('Elegido: Doce Mila'),
      ).toBeInTheDocument();
    });
  });
});

describe('changes that cannot be saved', () => {
  it('says so when the account refuses a change, until it is read', async () => {
    const cloud = new FakeCloud();
    cloud.addTrip('ana-trip', newCloudTrip(ANA, lisbonText));
    cloud.isRefusingWrites = true;
    const { services } = signedInAs(ANA, cloud);
    renderApp('/viaje/ana-trip/dia/2026-12-12', { accountServices: services });
    fireEvent.click(
      await screen.findByRole('link', { name: stopLinkName('Desayuno en Martim Moniz') }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir Doce Mila' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se ha podido guardar el último cambio.',
    );
    // The choice is taken back on screen too.
    expect(await screen.findByRole('button', { name: 'Elegir Doce Mila' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when this device cannot save', async () => {
    const database = createTestDatabase();
    const { tripId } = await saveDeviceTrip(database);
    const { dependencies } = renderApp('/', { database });
    vi.spyOn(dependencies.tripRepository, 'deleteTrip').mockRejectedValue(new Error('no space'));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await openTripOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar el viaje a Lisboa' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido guardar');
    expect(await dependencies.tripRepository.getTrip(tripId)).toBeDefined();
  });

  it('asks before signing out with changes not sent yet', async () => {
    const cloud = new FakeCloud();
    cloud.hasUnsentChanges = true;
    const { services, session } = signedInAs(ANA, cloud);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/', { accountServices: services });
    await openAccountMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('se perderán'));
    });
    expect(await screen.findByRole('button', { name: 'Cerrar sesión' })).toBeEnabled();
    expect(session.getState().status).toBe('signedIn');

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => {
      expect(session.getState().status).toBe('signedOut');
    });
  });

  it('signs out without asking when everything is saved', async () => {
    const { services, session } = signedInAs(ANA);
    const confirm = vi.spyOn(window, 'confirm');
    renderApp('/', { accountServices: services });
    await openAccountMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => {
      expect(session.getState().status).toBe('signedOut');
    });
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('trips that cannot be opened any more', () => {
  const brokenText = JSON.stringify({ ...JSON.parse(lisbonText), plan: {} });

  it('are listed with their data, and can be deleted', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.assign(navigator, { clipboard: { writeText } }));
    const cloud = new FakeCloud();
    cloud.addTrip('ana-trip', newCloudTrip(ANA, brokenText));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp('/', { accountServices: signedInAs(ANA, cloud).services });

    expect(await screen.findByText(/Este viaje no se puede abrir/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar los datos' }));
    expect(await screen.findByRole('button', { name: 'Datos copiados' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(brokenText);
    await openTripOptions();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar el viaje a Lisboa' }));
    expect(await screen.findByRole('heading', { name: '¿Adónde vamos?' })).toBeInTheDocument();
    expect(cloud.trips.size).toBe(0);
  });

  it('are also shown when signed in and they are only on this device', async () => {
    const database = createTestDatabase();
    const { device, tripId } = await saveDeviceTrip(database);
    await database.trips.update(tripId, { sourceText: brokenText });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp('/', { database, accountServices: signedInAs(ANA).services });
    expect(await screen.findByText('En este dispositivo')).toBeInTheDocument();
    await openTripOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar el viaje a Lisboa' }));
    expect(await screen.findByRole('heading', { name: '¿Adónde vamos?' })).toBeInTheDocument();
    expect((await device.listTrips()).unreadableTrips).toEqual([]);
  });
});

describe('uploading device trips to the account', () => {
  it.each(['isOffline', 'isRefusingWrites'] as const)(
    'keeps them on this device when the account does not get them (%s)',
    async (problem) => {
      const database = createTestDatabase();
      const { device } = await saveDeviceTrip(database);
      const { services, cloud } = signedInAs(ANA);
      cloud[problem] = true;
      renderApp('/', { database, accountServices: services });
      fireEvent.click(await screen.findByRole('button', { name: 'Subir a mi cuenta' }));
      expect(await screen.findByText(/Siguen en este dispositivo/)).toBeInTheDocument();
      expect((await device.listTrips()).trips).toHaveLength(1);
      expect(cloud.trips.size).toBe(0);
    },
  );

  it('moves them with their meal choices, reservations, day changes and visited stops', async () => {
    const database = createTestDatabase();
    const { device, tripId } = await saveDeviceTrip(database);
    const stopId = findBreakfastStopId();
    await device.selectMealOption({ tripId, stopId, restaurantId: 'R02' });
    const visitedAt = '2026-12-12T10:00:00.000Z';
    await device.setStopVisited({ tripId, stopIds: [stopId], isVisited: true, visitedAt });
    await device.setBooking({
      tripId,
      reservationId: 'L11',
      booking: { time: '10:30', note: undefined },
    });
    const dayChange: DayChange = {
      changeId: 'delay',
      createdAt: '2026-12-13T14:50:00Z',
      createdBy: undefined,
      adjustments: [{ kind: 'delay', stopId: '3-3', minutes: 25 }],
    };
    await device.addDayChange({ tripId, date: '2026-12-13' as IsoDate, change: dayChange });
    const { services, cloud } = signedInAs(ANA);
    renderApp('/', { database, accountServices: services });

    const banner = await screen.findByRole('complementary', {
      name: 'Tienes 1 viaje solo en este dispositivo',
    });
    fireEvent.click(within(banner).getByRole('button', { name: 'Subir a mi cuenta' }));

    expect(await screen.findByText('Se ha subido 1 viaje a tu cuenta.')).toBeInTheDocument();
    expect(await screen.findByRole('article')).toHaveTextContent('Lisboa');
    expect((await device.listTrips()).trips).toEqual([]);
    const [uploaded] = [...cloud.trips.values()];
    expect(uploaded?.mealSelections).toEqual({ [stopId]: 'R02' });
    expect(uploaded?.visitedStopIds.get(ANA.uid)).toEqual([stopId]);
    expect(uploaded?.visitTimes.get(ANA.uid)).toEqual({ [stopId]: visitedAt });
    expect(uploaded?.bookings).toEqual({ L11: { time: '10:30' } });
    expect(uploaded?.dayChanges).toEqual({
      '2026-12-13': [{ ...dayChange, createdBy: ANA.email }],
    });
  });

  it('is not offered without an account', async () => {
    const database = createTestDatabase();
    await saveDeviceTrip(database);
    renderApp('/', { database });
    expect(await screen.findByRole('article')).toHaveTextContent('Lisboa');
    expect(screen.queryByRole('button', { name: 'Subir a mi cuenta' })).not.toBeInTheDocument();
  });
});
