import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANA,
  createFakeAccountServices,
  failedSignIn,
  FakeAccountSession,
} from '../fakes/fakeAccount';
import { renderApp } from './renderApp';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'standalone');
});

function getAccountBar() {
  return within(screen.getByRole('region', { name: 'Tu cuenta' }));
}

describe('welcome screen', () => {
  it('is not shown when accounts are not configured', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tu cuenta' })).not.toBeInTheDocument();
  });

  it('waits while the saved session is being restored', () => {
    const { services } = createFakeAccountServices({
      session: new FakeAccountSession({ status: 'loading' }),
    });
    renderApp('/', { accountServices: services });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando');
  });

  it('says so when the account trips cannot be downloaded, instead of showing the device ones', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { services } = createFakeAccountServices({
      session: new FakeAccountSession({ status: 'signedIn', user: ANA }),
    });
    renderApp('/', {
      accountServices: { ...services, loadTripStore: () => Promise.reject(new Error('offline')) },
    });
    expect(await screen.findByText('Algo ha fallado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mis viajes' })).not.toBeInTheDocument();
  });

  it('opens straight into the app when the session is still open', async () => {
    const { services } = createFakeAccountServices({
      session: new FakeAccountSession({ status: 'signedIn', user: ANA }),
    });
    renderApp('/', { accountServices: services });
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tu cuenta: Ana García' }));
    expect(screen.getByText('Ana García')).toBeInTheDocument();
    expect(screen.getByText('ana@example.com')).toBeInTheDocument();
  });
});

describe('signing in with the accounts on the device', () => {
  it('shows Google’s button, offers One Tap and signs in with the chosen account', async () => {
    const { services, session, pickers } = createFakeAccountServices({ withAccountPicker: true });
    renderApp('/', { accountServices: services });

    fireEvent.click(await screen.findByRole('button', { name: 'Continuar como Ana' }));
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
    expect(session.receivedIdTokens).toEqual(['google-id-token-ana']);
    expect(pickers.some((picker) => picker.oneTapPrompts > 0)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Entrar con Google' })).not.toBeInTheDocument();
  });

  it('falls back to Google’s page when the device picker is not available', async () => {
    const { services, session } = createFakeAccountServices({
      withAccountPicker: true,
      isPickerAvailable: false,
    });
    renderApp('/', { accountServices: services });
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar con Google' }));
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
    expect(session.pageSignInCalls).toBe(1);
  });

  it('uses Google’s page in an installed iPhone app, where popups fail', async () => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    const { services, pickers } = createFakeAccountServices({ withAccountPicker: true });
    renderApp('/', { accountServices: services });
    expect(await screen.findByRole('button', { name: 'Entrar con Google' })).toBeInTheDocument();
    expect(pickers).toHaveLength(0);
    // There Google cannot offer Safari's accounts, so the first sign-in asks for them.
    expect(screen.getByText(/te pedirá tu correo y contraseña la primera vez/)).toBeInTheDocument();
  });

  it('says nothing about the iPhone app in a browser tab', async () => {
    const { services } = createFakeAccountServices();
    renderApp('/', { accountServices: services });
    await screen.findByRole('button', { name: 'Entrar con Google' });
    expect(screen.queryByText(/te pedirá tu correo/)).not.toBeInTheDocument();
  });
});

describe('signing in with Google’s page', () => {
  it('explains a blocked popup or a missing connection, and stays quiet if cancelled', async () => {
    const session = new FakeAccountSession();
    const { services } = createFakeAccountServices({ session });
    renderApp('/', { accountServices: services });
    const button = await screen.findByRole('button', { name: 'Entrar con Google' });

    session.pageSignInResult = failedSignIn('blocked');
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent(/ha bloqueado la ventana de Google/);

    session.pageSignInResult = failedSignIn('network');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Sin conexión/);

    session.pageSignInResult = failedSignIn('cancelled');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});

describe('using the app without an account', () => {
  it('remembers the choice and lets the user sign in later', async () => {
    const { services } = createFakeAccountServices();
    renderApp('/', { accountServices: services });
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar sin cuenta' }));
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();
    await screen.findByRole('region', { name: 'Tu cuenta' });
    expect(
      getAccountBar().getByText('Tus viajes se guardan solo en este dispositivo.'),
    ).toBeInTheDocument();

    cleanup();
    renderApp('/', { accountServices: services });
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();

    await screen.findByRole('region', { name: 'Tu cuenta' });
    fireEvent.click(getAccountBar().getByRole('button', { name: 'Entrar con Google' }));
    expect(await screen.findByRole('button', { name: 'Continuar sin cuenta' })).toBeInTheDocument();
  });
});

describe('signing out', () => {
  it('goes back to the welcome screen', async () => {
    const session = new FakeAccountSession({ status: 'signedIn', user: ANA });
    const { services } = createFakeAccountServices({ session });
    renderApp('/', { accountServices: services });
    fireEvent.click(await screen.findByRole('button', { name: 'Tu cuenta: Ana García' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByRole('button', { name: 'Continuar sin cuenta' })).toBeInTheDocument();
  });

  it('follows the session if it ends by itself', async () => {
    const session = new FakeAccountSession({ status: 'signedIn', user: ANA });
    const { services } = createFakeAccountServices({ session });
    renderApp('/', { accountServices: services });
    await screen.findByRole('heading', { name: 'Mis viajes' });
    act(() => {
      session.setState({ status: 'signedOut' });
    });
    expect(await screen.findByRole('button', { name: 'Continuar sin cuenta' })).toBeInTheDocument();
  });
});
