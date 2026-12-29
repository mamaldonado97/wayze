import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../src/shared/lib';
import { openSavedLisbonTrip } from './lisbonTripSetup';
import { renderApp } from './renderApp';
import { stopLinkName } from './stopLink';

// Leaflet needs a real layout engine; the map itself is checked by hand, its data here.
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-map">{children}</div>
  ),
  TileLayer: () => null,
  ZoomControl: () => null,
  Polyline: () => null,
  Tooltip: () => null,
  Marker: ({ title }: { title: string }) => <span data-testid="marker">{title}</span>,
}));

const speechSynthesisMock = {
  speak: vi.fn(),
  cancel: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
};

class SpeechSynthesisUtteranceMock {
  lang = '';
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

beforeEach(() => {
  // 13 days before the trip, at 10:00 in Lisbon.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
  vi.stubGlobal('speechSynthesis', speechSynthesisMock);
  vi.stubGlobal('SpeechSynthesisUtterance', SpeechSynthesisUtteranceMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function getBottomNav() {
  return within(screen.getByRole('navigation', { name: 'Secciones del viaje' }));
}

describe('importing and browsing the Lisbon trip', () => {
  it('opens the saved trip on its first day', async () => {
    const { router } = await openSavedLisbonTrip();
    expect(router.state.location.pathname).toMatch(/\/viaje\/.+\/dia\/2026-12-11$/);
    expect(screen.getAllByText('Llegada al aeropuerto de Lisboa')).toHaveLength(2);
    // Before the trip, "Siguiente" is the first stop: on the day on screen, so no date.
    expect(screen.getByText(/^Siguiente · \d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('says whose clock the times follow while the device keeps another one', async () => {
    process.env.TZ = 'Europe/Madrid';
    try {
      await openSavedLisbonTrip();
      expect(screen.getByText('Horas de Lisboa · 1 h menos que aquí')).toBeInTheDocument();
      fireEvent.click(getBottomNav().getByRole('link', { name: 'Resumen' }));
      await screen.findByRole('heading', { name: 'Resumen' });
      expect(screen.getByText('Horas de Lisboa · 1 h menos que aquí')).toBeInTheDocument();
    } finally {
      process.env.TZ = 'UTC';
    }
  });

  it('shows no time zone notice when the device keeps the destination clock', async () => {
    await openSavedLisbonTrip();
    expect(screen.queryByText(/^Horas de Lisboa/)).not.toBeInTheDocument();
  });

  it('dates the next stop when it is on another day than the one on screen', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    await screen.findByRole('list', { name: 'Paradas del día' });
    expect(screen.getByText(/^Siguiente · \d{2}:\d{2} · vie, 11 dic$/)).toBeInTheDocument();
  });

  it('opens a place at the top of the page, not where the day was scrolled to', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    const timeline = within(await screen.findByRole('list', { name: 'Paradas del día' }));
    const scrollTo = vi.spyOn(window, 'scrollTo');
    fireEvent.click(
      timeline.getByRole('link', { name: stopLinkName('Castelo de São Jorge (exterior)') }),
    );
    await screen.findByRole('heading', { name: /Castelo de São Jorge/ });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it('shows a day with its facts, stops, tags and transfers', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    const timeline = within(await screen.findByRole('list', { name: 'Paradas del día' }));
    expect(
      timeline.getByRole('link', { name: stopLinkName('Castelo de São Jorge (exterior)') }),
    ).toBeInTheDocument();
    expect(timeline.getAllByText('Exterior').length).toBeGreaterThan(0);
    // Only the tags that change what to do: most visits are free, and meals already say so.
    expect(timeline.queryByText('Gratis')).not.toBeInTheDocument();
    expect(timeline.queryByText('Comida')).not.toBeInTheDocument();
    // The app estimates the distance (straight line × 1.35); the slope is not counted.
    expect(timeline.getByText('A pie · 15 min · 710 m')).toBeInTheDocument();
    expect(screen.getByText('9:00 a 22:45')).toBeInTheDocument();
    // Sunset is calculated by the app (published: 17:13; the estimate is within a few minutes).
    expect(screen.getByText('17:16')).toBeInTheDocument();
  });

  it('puts the tickets next to «Cómo llegar» when paying is advised', async () => {
    const app = await openSavedLisbonTrip();
    await app.router.navigate(routes.place(app.tripId, 'L11'));
    await screen.findByRole('heading', { name: 'Mosteiro dos Jerónimos', level: 1 });
    const tickets = screen.getByRole('link', { name: 'Comprar entradas' });
    expect(
      tickets.compareDocumentPosition(
        screen.getByRole('heading', { name: '¿Merece la pena pagar?' }),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getAllByRole('link', { name: 'Comprar entradas' })).toHaveLength(1);
  });

  it('explains a place, reads the guide aloud and says whether to pay', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    fireEvent.click(
      await screen.findByRole('link', { name: stopLinkName('Castelo de São Jorge (exterior)') }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Castelo de São Jorge', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('sáb, 12 dic: 09:00–18:00')).toBeInTheDocument();
    expect(screen.getByText(/^En el plan: sáb, 12 dic · /)).toBeInTheDocument();
    // «Cómo llegar» comes first, before anything to read.
    const directions = screen.getByRole('link', { name: 'Cómo llegar' });
    const guideTitle = screen.getByRole('heading', { name: 'Te lo cuenta el guía' });
    expect(directions.compareDocumentPosition(guideTitle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // The other days' hours, one per line.
    expect(screen.getByText(/^vie, 11 dic: /).tagName).toBe('LI');
    expect(screen.getByText(/^dom, 13 dic: /).tagName).toBe('LI');
    expect(screen.getByRole('heading', { name: 'Qué estás viendo' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Un poco de historia' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Leer la explicación completa' }));
    expect(screen.getByRole('heading', { name: 'Un poco de historia' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ver menos' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Escuchar' }));
    const [utterance] = speechSynthesisMock.speak.mock.calls[0] as [SpeechSynthesisUtteranceMock];
    expect(utterance.lang).toBe('es-ES');
    expect(utterance.text).toContain('Qué estás viendo.');
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(speechSynthesisMock.pause).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(speechSynthesisMock.resume).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(screen.getByRole('button', { name: 'Escuchar' })).toBeInTheDocument();

    expect(screen.getByText('Mejor verlo por fuera')).toBeInTheDocument();
    // Better from outside: the tickets stay with the verdict, not up with «Cómo llegar».
    const worthPaying = screen.getByRole('heading', { name: '¿Merece la pena pagar?' });
    expect(
      worthPaying.compareDocumentPosition(screen.getByRole('link', { name: 'Comprar entradas' })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText('Entrada de adulto: 17 €')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Museu do Aljube' })).toBeInTheDocument();
    expect(screen.getByText('Hasta Portas do Sol y Santa Luzia')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Castelo%20de%20S%C3%A3o%20Jorge%2C%20Rua%20de%20Santa%20Cruz%20do%20Castelo%2C%201100-129%20Lisboa',
    );
  });

  it('hides the listen button when the browser cannot speak', async () => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, 'speechSynthesis');
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    fireEvent.click(await screen.findByRole('link', { name: stopLinkName('Graça') }));
    await screen.findByRole('heading', { name: 'Graça', level: 1 });
    expect(screen.queryByRole('button', { name: 'Escuchar' })).not.toBeInTheDocument();
  });

  it('opens a meal like a place to choose among its options; the day shows only the chosen one', async () => {
    const { dependencies } = await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    const breakfast = await screen.findByRole('link', {
      name: stopLinkName('Desayuno en Martim Moniz'),
    });
    expect(within(breakfast).getByText('Elegido: Continental')).toBeInTheDocument();
    expect(screen.queryByText(/Doce Mila/)).not.toBeInTheDocument();

    fireEvent.click(breakfast);
    expect(
      await screen.findByRole('heading', { name: 'Desayuno en Martim Moniz', level: 1 }),
    ).toBeInTheDocument();
    const options = within(
      screen.getByRole('list', { name: 'Opciones para Desayuno en Martim Moniz' }),
    );
    expect(options.getAllByRole('article')).toHaveLength(3);
    // The chosen option says so on its card, and has no «Elegir» button.
    const findOption = (name: string): HTMLElement => {
      const option = options
        .getAllByRole('article')
        .find((candidate) => within(candidate).queryByRole('heading', { name }) !== null);
      if (option === undefined) {
        throw new Error(`No option named ${name}`);
      }
      return option;
    };
    expect(within(findOption('Continental')).getByText('Elegida')).toBeVisible();
    expect(options.queryByRole('button', { name: 'Elegir Continental' })).not.toBeInTheDocument();
    expect(options.getByRole('link', { name: 'Llamar a Doce Mila' })).toHaveAttribute(
      'href',
      'tel:+351210000102',
    );
    expect(options.getByRole('link', { name: 'Ver Doce Mila en Google Maps' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Doce%20Mila%2C%20Rua%20da%20Palma%2C%20Lisboa',
    );

    fireEvent.click(options.getByRole('button', { name: 'Elegir Doce Mila' }));
    await waitFor(() => {
      expect(options.queryByRole('button', { name: 'Elegir Doce Mila' })).not.toBeInTheDocument();
    });
    expect(within(findOption('Doce Mila')).getByText('Elegida')).toBeVisible();
    expect(options.getByRole('button', { name: 'Elegir Continental' })).toBeInTheDocument();
    const [storedTrip] = (await dependencies.tripRepository.listTrips()).trips;
    expect(storedTrip?.mealSelections).toEqual({ '2-1': 'R02' });

    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    const updatedBreakfast = await screen.findByRole('link', {
      name: stopLinkName('Desayuno en Martim Moniz'),
    });
    expect(within(updatedBreakfast).getByText('Elegido: Doce Mila')).toBeInTheDocument();
  });

  it('ticks stops off as visited from the day and dims them, following the day in order', async () => {
    const { dependencies } = await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    const toggle = await screen.findByRole('button', { name: 'Marcar Graça como visitada' });
    const getToggle = (title: string) =>
      screen.getByRole('button', { name: `Marcar ${title} como visitada` });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    // Arrivals, departures and the accommodation cannot be ticked off.
    expect(screen.getAllByRole('button', { name: /como visitada$/ })).toHaveLength(12);

    fireEvent.click(toggle);
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
    });
    const item = toggle.closest('li');
    expect(item?.className).toMatch(/visited/);
    expect(within(item as HTMLElement).getByText('Visitada')).toBeInTheDocument();
    // The stops before it that day are ticked off too; the ones after are not.
    expect(getToggle('Desayuno en Martim Moniz')).toHaveAttribute('aria-pressed', 'true');
    expect(getToggle('Miradouro da Senhora do Monte')).toHaveAttribute('aria-pressed', 'true');
    expect(getToggle('Castelo de São Jorge (exterior)')).toHaveAttribute('aria-pressed', 'false');
    expect((await dependencies.tripRepository.listTrips()).trips[0]?.visitedStopIds).toEqual([
      '2-1',
      '2-2',
      '2-3',
    ]);

    // Unticking a stop unticks the later ones and keeps the earlier ones.
    fireEvent.click(getToggle('Miradouro da Senhora do Monte'));
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });
    expect(getToggle('Miradouro da Senhora do Monte')).toHaveAttribute('aria-pressed', 'false');
    expect(getToggle('Desayuno en Martim Moniz')).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers the morning, the afternoon and the whole day in Google Maps', async () => {
    await openSavedLisbonTrip();
    expect(getBottomNav().queryByRole('link', { name: 'Comidas' })).not.toBeInTheDocument();
    fireEvent.click(getBottomNav().getByRole('link', { name: 'Mapa' }));
    expect(await screen.findByRole('heading', { name: 'Mapa del día' })).toBeInTheDocument();
    // Day 1 goes from the airport (a plane) to the accommodation (a house); walking routes
    // leave the airport out, so there is no route.
    expect((await screen.findAllByTestId('marker')).map((marker) => marker.textContent)).toEqual([
      'Llegada al aeropuerto de Lisboa',
      'Alojamiento',
    ]);
    expect(screen.queryByRole('region', { name: 'Abrir en Google Maps' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Colores del mapa' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    // The day starts and ends at the accommodation, around its 12 numbered stops.
    await waitFor(() => {
      expect(screen.getAllByTestId('marker')).toHaveLength(14);
    });
    expect(screen.getByRole('list', { name: 'Colores del mapa' })).toHaveTextContent(
      'VisitasComidas',
    );
    const markers = screen.getAllByTestId('marker').map((marker) => marker.textContent);
    expect([markers.at(0), markers.at(1), markers.at(-1)]).toEqual([
      'Alojamiento',
      '1. Desayuno en Martim Moniz',
      'Alojamiento',
    ]);
    const routes = within(screen.getByRole('region', { name: 'Abrir en Google Maps' }));
    const morning = routes.getByRole('link', { name: 'Por la mañana' });
    expect(morning).toHaveAttribute('href', expect.stringContaining('origin=Rua%20Martim%20Vaz'));
    expect(morning).toHaveAttribute(
      'href',
      expect.stringContaining('destination=Taberna%20da%20Baixa'),
    );
    expect(routes.getByText('Alojamiento → Comida en la Baixa · 9 paradas')).toBeInTheDocument();
    expect(routes.getByRole('link', { name: 'Por la tarde' })).toHaveAttribute(
      'href',
      expect.stringContaining('destination=Rua%20Martim%20Vaz'),
    );
    expect(routes.getByText('Comida en la Baixa → Alojamiento · 6 paradas')).toBeInTheDocument();
    // 14 points are more than the 11 a Google Maps link accepts.
    expect(routes.queryByText('Itinerario completo')).not.toBeInTheDocument();
    expect(routes.getByText(/Google Maps admite 11 paradas/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Día 3/ }));
    const dayThreeRoutes = within(
      await screen.findByRole('region', { name: 'Abrir en Google Maps' }),
    );
    expect(
      await dayThreeRoutes.findByRole('link', { name: 'Itinerario completo' }),
    ).toBeInTheDocument();
    // The last day ends at the airport (a plane) instead of the accommodation.
    expect(screen.getAllByTestId('marker').at(-1)?.textContent).toBe(
      'Aeropuerto y vuelo de vuelta',
    );
    expect(screen.getByRole('link', { name: 'Desayuno' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/comida\/3-1$/),
    );
  });

  it('summarises budget, notices, days and practical information', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(getBottomNav().getByRole('link', { name: 'Resumen' }));
    expect(
      await screen.findByRole('heading', { name: 'Presupuesto por persona' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^128,20\s€ – 175,20\s€$/)).toBeInTheDocument();
    expect(screen.getByText('Sin vuelos ni alojamiento.')).toBeInTheDocument();
    const directions = screen.getByRole('link', { name: /^Alojamiento.*Cómo llegar$/ });
    expect(directions).toHaveTextContent('Rua Martim Vaz 80, Lisboa');
    expect(directions).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=Rua%20Martim%20Vaz%2080%2C%20Lisboa',
    );
    expect(screen.getByRole('link', { name: /sáb, 12 dic/ })).toBeInTheDocument();
  });

  it('opens what takes reading in the summary in a sheet, and closes it', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(getBottomNav().getByRole('link', { name: 'Resumen' }));
    const openSheet = async (name: RegExp) => {
      fireEvent.click(await screen.findByRole('button', { name }));
      return screen.findByRole('dialog');
    };

    const plugs = await openSheet(/^Enchufes$/);
    expect(
      within(plugs).getByText('Enchufes de tipo F, 230 V, los mismos que en España.'),
    ).toBeInTheDocument();
    fireEvent.click(within(plugs).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const notices = await openSheet(/^Avisos/);
    expect(within(notices).getByText(/Compra online la entrada al claustro/)).toBeInTheDocument();
    expect(within(notices).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.keyDown(notices, { key: 'Escape' });

    const pass = await openSheet(/^Bono de transporte/);
    expect(within(pass).getByText('Dónde conseguirlo')).toBeInTheDocument();
  });

  it('lists the trip on "Mis viajes" with countdown and reservations, and deletes it', async () => {
    await openSavedLisbonTrip();
    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    const card = await screen.findByRole('article');
    expect(within(card).getByText('Faltan 13 días')).toBeInTheDocument();
    expect(within(card).getByText('1 entrada por reservar')).toBeInTheDocument();
    expect(within(card).getByText('11–13 dic')).toBeInTheDocument();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(within(card).getByRole('button', { name: 'Opciones del viaje a Lisboa' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Borrar el viaje a Lisboa' }));
    expect(await screen.findByRole('heading', { name: '¿Adónde vamos?' })).toBeInTheDocument();
  });

  it('warns when offline and keeps working from the device copy', async () => {
    await openSavedLisbonTrip();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText(/Sin conexión · datos del/)).toBeInTheDocument();
  });
});

describe('routes that lead nowhere', () => {
  it('reports a trip that is not on this device', async () => {
    renderApp('/viaje/no-existe/dia/2026-12-11');
    expect(
      await screen.findByRole('heading', { name: 'No encontramos este viaje' }),
    ).toBeInTheDocument();
  });

  it('reports an unknown page', async () => {
    renderApp('/otra-cosa');
    expect(await screen.findByRole('link', { name: 'Ir a Mis viajes' })).toBeInTheDocument();
  });

  it('sends a date outside the trip, and the bare trip URL, to the day that makes sense', async () => {
    const { router } = await openSavedLisbonTrip();
    const tripPath = router.state.location.pathname.replace(/\/dia\/.*$/, '');
    await act(() => router.navigate(`${tripPath}/dia/2030-01-01`));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`${tripPath}/dia/2026-12-11`);
    });
    await act(() => router.navigate(`${tripPath}/mapa/nada`));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`${tripPath}/mapa/2026-12-11`);
    });
    await act(() => router.navigate(tripPath));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`${tripPath}/dia/2026-12-11`);
    });
  });

  it('reports unknown places and meals inside a trip', async () => {
    const { router } = await openSavedLisbonTrip();
    const tripPath = router.state.location.pathname.replace(/\/dia\/.*$/, '');
    await act(() => router.navigate(`${tripPath}/lugar/L99`));
    expect(await screen.findByText('Este lugar no está en el viaje.')).toBeInTheDocument();
    // 2-2 is a visit, not a meal.
    await act(() => router.navigate(`${tripPath}/comida/2-2`));
    expect(await screen.findByText('Esta comida no está en el viaje.')).toBeInTheDocument();
  });
});
