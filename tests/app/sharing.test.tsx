import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountUser } from '../../src/infrastructure/firebase';
import { buildShareLinkUrl } from '../../src/features/sharing';
import { ANA, createFakeAccountServices, FakeAccountSession, LUIS } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { lisbonText } from '../fixtures/lisbonTrip';
import { openSavedLisbonTrip } from './lisbonTripSetup';
import { renderApp } from './renderApp';
import { stopLinkName } from './stopLink';

const TRIP_ID = 'ana-trip';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function cloudWithAnasTrip(): FakeCloud {
  const cloud = new FakeCloud();
  cloud.addTrip(TRIP_ID, newCloudTrip(ANA, lisbonText));
  return cloud;
}

function renderAs(user: AccountUser, cloud: FakeCloud, path: string) {
  const session = new FakeAccountSession({ status: 'signedIn', user });
  const { services } = createFakeAccountServices({ session, cloud });
  return { ...renderApp(path, { accountServices: services }), session };
}

function readerLink(code: string) {
  return {
    code,
    tripId: TRIP_ID,
    role: 'reader' as const,
    createdAt: '2026-11-28T10:00:00.000Z',
    createdBy: ANA.uid,
  };
}

function getPeople() {
  return within(screen.getByRole('list', { name: 'Con acceso' }));
}

describe('sharing a trip by email', () => {
  it('adds someone, who then sees it among their trips, and lets the owner remove them', async () => {
    const cloud = cloudWithAnasTrip();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/resumen`);
    fireEvent.click(await screen.findByRole('link', { name: 'Compartir' }));
    expect(await screen.findByText('Todavía no lo has compartido con nadie.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Correo de Google de la otra persona'), {
      target: { value: ' Luis@Example.com ' },
    });
    fireEvent.click(screen.getAllByLabelText('Ver el viaje')[0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));

    expect(
      await screen.findByText('Listo: luis@example.com ya puede abrir el viaje.'),
    ).toBeInTheDocument();
    expect(await getPeople().findByText('luis@example.com')).toBeInTheDocument();
    expect(getPeople().getByRole('combobox', { name: 'Permiso de luis@example.com' })).toHaveValue(
      'reader',
    );
    expect(cloud.trips.get(TRIP_ID)?.members.get(LUIS.email)).toBe('reader');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar a luis@example.com del viaje' }));
    await waitFor(() => {
      expect(cloud.trips.get(TRIP_ID)?.members.has(LUIS.email)).toBe(false);
    });
    expect(await screen.findByText('Todavía no lo has compartido con nadie.')).toBeInTheDocument();
  });

  it('explains a mistyped email, the owner’s own email and a missing connection', async () => {
    const cloud = cloudWithAnasTrip();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    const emailField = await screen.findByLabelText('Correo de Google de la otra persona');
    const share = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    };

    fireEvent.change(emailField, { target: { value: 'luis@example' } });
    share();
    expect(await screen.findByText('Ese correo no parece válido. Revísalo.')).toBeInTheDocument();

    fireEvent.change(emailField, { target: { value: ANA.email } });
    share();
    expect(await screen.findByText('Ese es tu correo: el viaje ya es tuyo.')).toBeInTheDocument();

    cloud.isOffline = true;
    fireEvent.change(emailField, { target: { value: LUIS.email } });
    share();
    expect(
      await screen.findByText('Sin conexión. Para compartir hace falta internet.'),
    ).toBeInTheDocument();
    expect(cloud.trips.get(TRIP_ID)?.members.size).toBe(0);
  });

  it('shows members who has the trip, without letting them share it', async () => {
    const cloud = cloudWithAnasTrip();
    cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, 'writer'));
    renderAs(LUIS, cloud, `/viaje/${TRIP_ID}/resumen`);
    fireEvent.click(await screen.findByRole('link', { name: 'Personas' }));

    expect(await getPeople().findByText('luis@example.com')).toBeInTheDocument();
    expect(getPeople().getByText('ana@example.com · propietario')).toBeInTheDocument();
    expect(screen.getByText(/Solo quien creó el viaje puede compartirlo/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Correo de Google de la otra persona')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar a/ })).not.toBeInTheDocument();
  });

  it('is not offered for a trip that is only on this device', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('link', { name: 'Resumen' }));
    await screen.findByRole('heading', { name: 'Resumen' });
    expect(screen.queryByRole('link', { name: 'Compartir' })).not.toBeInTheDocument();
  });
});

describe('changing who has access', () => {
  function cloudSharedWithLuis(): FakeCloud {
    const cloud = cloudWithAnasTrip();
    cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, 'reader'));
    return cloud;
  }

  it('changes someone’s permission from the list', async () => {
    const cloud = cloudSharedWithLuis();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    const permission = await screen.findByRole('combobox', {
      name: 'Permiso de luis@example.com',
    });
    expect(permission).toHaveValue('reader');

    fireEvent.change(permission, { target: { value: 'writer' } });
    await waitFor(() => {
      expect(cloud.trips.get(TRIP_ID)?.members.get(LUIS.email)).toBe('writer');
    });
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Permiso de luis@example.com' })).toHaveValue(
        'writer',
      );
    });
  });

  it('offers to switch the links off when removing someone, so they cannot come back', async () => {
    const cloud = cloudSharedWithLuis();
    const link = {
      code: 'link-code-0123456789abcdef',
      tripId: TRIP_ID,
      role: 'reader',
      createdAt: '2026-11-28T10:00:00.000Z',
      createdBy: ANA.uid,
    } as const;
    cloud.invites.set(link.code, link);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    await screen.findByRole('button', { name: /Desactivar el enlace/ });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar a luis@example.com del viaje' }));

    expect(
      await screen.findByRole('button', { name: 'Crear enlace para ver el viaje' }),
    ).toBeInTheDocument();
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining('podrá volver a entrar'));
    expect(cloud.trips.get(TRIP_ID)?.members.size).toBe(0);
    expect(cloud.invites.size).toBe(0);
  });

  it('can remove someone and keep the links', async () => {
    const cloud = cloudSharedWithLuis();
    cloud.invites.set('kept-code-0123456789abcdef', {
      code: 'kept-code-0123456789abcdef',
      tripId: TRIP_ID,
      role: 'reader',
      createdAt: '2026-11-28T10:00:00.000Z',
      createdBy: ANA.uid,
    });
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true).mockReturnValueOnce(false);
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    await screen.findByRole('button', { name: /Desactivar el enlace/ });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar a luis@example.com del viaje' }));
    await waitFor(() => {
      expect(cloud.trips.get(TRIP_ID)?.members.size).toBe(0);
    });
    expect(cloud.invites.size).toBe(1);
  });

  it('changes someone’s email, keeping their permission', async () => {
    const cloud = cloudSharedWithLuis();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el correo de luis@example.com' }),
    );
    const emailField = screen.getByLabelText('Nuevo correo de Google para luis@example.com');
    expect(emailField).toHaveValue(LUIS.email);

    fireEvent.change(emailField, { target: { value: 'Luis.Perez@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await getPeople().findByText('luis.perez@example.com')).toBeInTheDocument();
    expect(getPeople().queryByText(LUIS.email)).not.toBeInTheDocument();
    expect([...(cloud.trips.get(TRIP_ID)?.members ?? [])]).toEqual([
      ['luis.perez@example.com', 'reader'],
    ]);
  });

  it('keeps editing when the new email is not valid, and can be cancelled', async () => {
    const cloud = cloudSharedWithLuis();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el correo de luis@example.com' }),
    );
    fireEvent.change(screen.getByLabelText('Nuevo correo de Google para luis@example.com'), {
      target: { value: ANA.email },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Ese es tu correo: el viaje ya es tuyo.')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Nuevo correo de Google para luis@example.com'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await getPeople().findByText(LUIS.email)).toBeInTheDocument();
    expect(cloud.trips.get(TRIP_ID)?.members.get(LUIS.email)).toBe('reader');
  });
});

describe('sharing a trip with a link', () => {
  it('creates a link that someone else opens to join, and switches it off', async () => {
    const cloud = cloudWithAnasTrip();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    const createName = 'Crear enlace para ver y ajustar el viaje';
    fireEvent.click(await screen.findByRole('button', { name: createName }));

    const linkField = await screen.findByRole('textbox', {
      name: 'Enlace para ver y ajustar el viaje',
    });
    const [code = ''] = [...cloud.invites.keys()];
    expect(linkField).toHaveValue(
      buildShareLinkUrl({ code, origin: window.location.origin, basePath: '/' }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Desactivar el enlace para ver y ajustar el viaje' }),
    );
    expect(await screen.findByRole('button', { name: createName })).toBeInTheDocument();
    expect(cloud.invites.size).toBe(0);
  });

  it('allows one link of each kind and no more', async () => {
    const cloud = cloudWithAnasTrip();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    fireEvent.click(await screen.findByRole('button', { name: 'Crear enlace para ver el viaje' }));
    await screen.findByRole('textbox', { name: 'Enlace para ver el viaje' });
    const createWriter = screen.getByRole('button', {
      name: 'Crear enlace para ver y ajustar el viaje',
    });
    await waitFor(() => {
      expect(createWriter).toBeEnabled();
    });
    fireEvent.click(createWriter);
    await screen.findByRole('textbox', { name: 'Enlace para ver y ajustar el viaje' });
    expect(screen.queryByRole('button', { name: /^Crear enlace/ })).not.toBeInTheDocument();
    expect([...cloud.invites.values()].map(({ role }) => role)).toEqual(['reader', 'writer']);
  });

  it('shows the link made meanwhile on another device instead of a second one', async () => {
    const cloud = cloudWithAnasTrip();
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    const create = await screen.findByRole('button', { name: 'Crear enlace para ver el viaje' });
    cloud.invites.set('other-device-0123456789ab', readerLink('other-device-0123456789ab'));
    fireEvent.click(create);
    expect(await screen.findByRole('textbox', { name: 'Enlace para ver el viaje' })).toHaveValue(
      buildShareLinkUrl({
        code: 'other-device-0123456789ab',
        origin: window.location.origin,
        basePath: '/',
      }),
    );
    expect(cloud.invites.size).toBe(1);
  });

  it('still lists every link created when several of a kind were allowed', async () => {
    const cloud = cloudWithAnasTrip();
    for (const code of ['old-link-a-0123456789abc', 'old-link-b-0123456789abc']) {
      cloud.invites.set(code, readerLink(code));
    }
    renderAs(ANA, cloud, `/viaje/${TRIP_ID}/compartir`);
    expect(
      await screen.findAllByRole('button', { name: 'Desactivar el enlace para ver el viaje' }),
    ).toHaveLength(2);
  });

  it('joins the trip when a signed-in person opens the link', async () => {
    const cloud = cloudWithAnasTrip();
    cloud.invites.set('link-code-0123456789abcdef', {
      code: 'link-code-0123456789abcdef',
      tripId: TRIP_ID,
      role: 'reader',
      createdAt: '2026-11-28T10:00:00.000Z',
      createdBy: ANA.uid,
    });
    const { router } = renderAs(LUIS, cloud, '/unirse/link-code-0123456789abcdef');

    await waitFor(() => {
      expect(router.state.location.pathname).toContain(`/viaje/${TRIP_ID}/dia/`);
    });
    expect(cloud.trips.get(TRIP_ID)?.members.get(LUIS.email)).toBe('reader');
  });

  it('explains a link that no longer works', async () => {
    renderAs(LUIS, cloudWithAnasTrip(), '/unirse/revoked-code-0123456789abcdef');
    expect(await screen.findByText('Este enlace ya no lleva a ningún viaje')).toBeInTheDocument();
  });

  it('says what the link is and signs in from there, without the welcome screen', async () => {
    const { services } = createFakeAccountServices({ cloud: cloudWithAnasTrip() });
    renderApp('/unirse/link-code-0123456789abcdef', { accountServices: services });
    expect(await screen.findByRole('heading', { name: 'Te vienes de viaje' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar sin cuenta' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }));
    // This code was never created: signing in went on to try the link.
    expect(await screen.findByText('Este enlace ya no lleva a ningún viaje')).toBeInTheDocument();
  });

  it('can be tried again when there was no connection', async () => {
    const cloud = cloudWithAnasTrip();
    cloud.isOffline = true;
    renderAs(LUIS, cloud, '/unirse/revoked-code-0123456789abcdef');
    expect(await screen.findByText('Necesitas conexión para abrirlo')).toBeInTheDocument();
    cloud.isOffline = false;
    fireEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }));
    expect(await screen.findByText('Este enlace ya no lleva a ningún viaje')).toBeInTheDocument();
  });
});

describe('what each person can do with a shared trip', () => {
  it('lets a reader look at the meal options but not choose', async () => {
    const cloud = cloudWithAnasTrip();
    cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, 'reader'));
    renderAs(LUIS, cloud, `/viaje/${TRIP_ID}/dia/2026-12-12`);
    fireEvent.click(
      await screen.findByRole('link', { name: stopLinkName('Desayuno en Martim Moniz') }),
    );

    expect(await screen.findByText(/Solo puedes ver este viaje/)).toBeInTheDocument();
    expect(screen.getByText('Doce Mila')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Elegir/ })).not.toBeInTheDocument();
  });

  it('lets a writer choose meals for everyone', async () => {
    const cloud = cloudWithAnasTrip();
    cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, 'writer'));
    renderAs(LUIS, cloud, `/viaje/${TRIP_ID}/dia/2026-12-12`);
    fireEvent.click(
      await screen.findByRole('link', { name: stopLinkName('Desayuno en Martim Moniz') }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir Doce Mila' }));
    await waitFor(() => {
      expect(Object.values(cloud.trips.get(TRIP_ID)?.mealSelections ?? {})).toEqual(['R02']);
    });
  });
});
