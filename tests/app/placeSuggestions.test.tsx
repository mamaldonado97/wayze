import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFakePlaceSearch,
  LISBON_ACCOMMODATION,
  LISBON_AIRPORT,
  LONDON_AIRPORT,
} from '../fakes/fakePlaceSearch';
import { fillLisbonForm } from './lisbonTripSetup';
import { renderApp } from './renderApp';

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('the airport field', () => {
  it('suggests airports by city or code and takes one with the keyboard', async () => {
    renderApp('/nuevo-viaje');
    const airport = await screen.findByRole('combobox', { name: 'Aeropuerto de llegada' });
    fireEvent.change(airport, { target: { value: 'lisboa' } });
    expect(
      await screen.findByRole('option', { name: /Lisbon Humberto Delgado Airport \(LIS\)/ }),
    ).toHaveTextContent('Lisboa, Portugal');
    expect(airport).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(airport, { key: 'ArrowDown' });
    fireEvent.keyDown(airport, { key: 'Enter' });
    expect(airport).toHaveValue('Lisbon Humberto Delgado Airport (LIS)');
    expect(airport).toHaveAttribute('aria-expanded', 'false');
  });

  it('counts on passport control when the airport picked is outside the Schengen area', async () => {
    const { placeSearch } = createFakePlaceSearch({ airports: [LISBON_AIRPORT, LONDON_AIRPORT] });
    renderApp('/nuevo-viaje', { placeSearch });
    const airport = await screen.findByRole('combobox', { name: 'Aeropuerto de llegada' });
    const passportControl = screen.getByRole('checkbox', {
      name: 'Hay control de pasaportes a la vuelta',
    });
    expect(passportControl).not.toBeChecked();
    expect(passportControl).toHaveAccessibleDescription(/en el aeropuerto 2 h antes/);
    fireEvent.change(airport, { target: { value: 'londres' } });
    fireEvent.click(await screen.findByRole('option', { name: /Heathrow/ }));
    expect(passportControl).toBeChecked();
    expect(passportControl).toHaveAccessibleDescription(/en el aeropuerto 3 h antes/);
    fireEvent.click(passportControl);
    expect(passportControl).not.toBeChecked();
  });

  it('keeps whatever is typed when no airport matches', async () => {
    renderApp('/nuevo-viaje');
    const airport = await screen.findByRole('combobox', { name: 'Aeropuerto de salida' });
    fireEvent.change(airport, { target: { value: 'Aeródromo de pueblo' } });
    expect(await screen.findByText(/Ningún aeropuerto coincide/)).toBeInTheDocument();
    fireEvent.keyDown(airport, { key: 'Enter' });
    expect(airport).toHaveValue('Aeródromo de pueblo');
  });
});

describe('the accommodation field', () => {
  it('suggests addresses after a few letters and gives the AI the one picked', async () => {
    const { placeSearch, searchedQueries } = createFakePlaceSearch({
      addresses: [LISBON_ACCOMMODATION],
    });
    renderApp('/nuevo-viaje', { placeSearch });
    await fillLisbonForm();
    const address = screen.getByRole('combobox', { name: 'Dirección del alojamiento' });
    fireEvent.change(address, { target: { value: 'Ru' } });
    fireEvent.change(address, { target: { value: 'Rua Martim' } });
    fireEvent.click(await screen.findByRole('option', { name: /Rua Martim Vaz 80/ }));
    expect(address).toHaveValue('Rua Martim Vaz 80, 1150-245 Lisboa, Portugal');
    expect(await screen.findByText('Situado en el mapa.')).toBeInTheDocument();
    // Too short to search, and the searches wait for a pause in the typing.
    expect(searchedQueries).not.toContain('Ru');

    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar prompt' }));
    await screen.findByText(/Prompt copiado/);
    const [prompt] = writeText.mock.calls[0] ?? [];
    expect(prompt).toContain(
      '- Alojamiento: Rua Martim Vaz 80, 1150-245 Lisboa, Portugal (coordenadas 38.716677,-9.138248)',
    );
  });

  it('says when there is no connection to suggest from', async () => {
    renderApp('/nuevo-viaje', {
      placeSearch: {
        searchAddresses: () => Promise.resolve({ ok: false, error: 'offline' }),
        loadAirports: () => Promise.resolve([]),
      },
    });
    const address = await screen.findByRole('combobox', { name: 'Dirección del alojamiento' });
    fireEvent.change(address, { target: { value: 'Rua Martim Vaz 80' } });
    await waitFor(() => {
      expect(address).toHaveAccessibleDescription(/Sin conexión no hay sugerencias/);
    });
  });
});
