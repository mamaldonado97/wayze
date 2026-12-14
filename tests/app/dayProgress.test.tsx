import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../src/shared/lib';
import { atLisbonTime } from '../fixtures/lisbonTrip';
import { openSavedLisbonTrip } from './lisbonTripSetup';

const LAST_DAY = '2026-12-13';
const FAR_BELOW_THE_SCREEN = 2000;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

/** The last day of Lisbon opened at `lisbonTime`. */
async function openLastDayAt(lisbonTime: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T${lisbonTime}`) });
  const app = await openSavedLisbonTrip();
  await app.router.navigate(routes.day(app.tripId, LAST_DAY));
  const timeline = within(await screen.findByRole('list', { name: 'Paradas del día' }));
  return { app, timeline };
}

/** The item of the timeline that holds the stop titled `title`. */
function findTimelineItem(title: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((candidate) => within(candidate).queryByText(title) !== null);
  if (item === undefined) {
    throw new Error(`No timeline item for ${title}`);
  }
  return item;
}

describe('the stop the travellers are at', () => {
  it('marks it «Ahora» while the card points to the next one, with when to leave', async () => {
    const { timeline } = await openLastDayAt('11:30');
    expect(screen.getByText('Comida en Belém', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('Sal a las 12:00 · 15 min de trayecto')).toBeInTheDocument();
    expect(findTimelineItem('LX Factory')).toHaveAttribute('aria-current', 'step');
    expect(within(findTimelineItem('LX Factory')).getByText('Ahora')).toBeInTheDocument();

    fireEvent.click(timeline.getByRole('button', { name: 'Marcar LX Factory como visitada' }));
    await waitFor(() => {
      expect(findTimelineItem('Comida en Belém')).toHaveAttribute('aria-current', 'step');
    });
    // Ticked off, and with it the breakfast before; it stays in sight, not folded away.
    expect(
      timeline.getByRole('button', { name: 'Marcar LX Factory como visitada' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(timeline.getByRole('button', { name: 'Marcar Desayuno como visitada' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Now on the way to lunch, in time: the line «ahora» stands before it.
    expect(
      within(findTimelineItem('Comida en Belém')).getByText('Vais hacia aquí').parentElement
        ?.className,
    ).toMatch(/nowLine/);
  });

  it('draws the line «ahora» only on the way to a stop in time, not when running late', async () => {
    const { timeline } = await openLastDayAt('14:30');
    // Still at the LX Factory long after it ended: ticking it off is leaving it now.
    fireEvent.click(timeline.getByRole('button', { name: 'Ver 3 paradas anteriores' }));
    fireEvent.click(timeline.getByRole('button', { name: 'Marcar LX Factory como visitada' }));
    await waitFor(() => {
      expect(findTimelineItem('Comida en Belém')).toHaveAttribute('aria-current', 'step');
    });
    expect(screen.getByText('Vais 2 h 30 min por detrás del plan')).toBeInTheDocument();
    const marker = within(findTimelineItem('Comida en Belém')).getByText('Vais hacia aquí');
    expect(marker.parentElement?.className).not.toMatch(/nowLine/);
  });

  it('says to leave now once the time to set off is past', async () => {
    await openLastDayAt('12:05');
    expect(screen.getByText('Sal ya · 15 min de trayecto')).toBeInTheDocument();
  });

  it('folds away the stops before it, and shows them on demand', async () => {
    const { timeline } = await openLastDayAt('14:30');
    expect(timeline.queryByText('Desayuno')).not.toBeInTheDocument();
    const toggle = timeline.getByRole('button', { name: 'Ver 3 paradas anteriores' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(timeline.getByText('Desayuno')).toBeInTheDocument();
    expect(timeline.getByRole('button', { name: 'Ocultar paradas anteriores' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('shows no progress on another day than today', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T14:30`) });
    const app = await openSavedLisbonTrip();
    await app.router.navigate(routes.day(app.tripId, '2026-12-12'));
    expect(await screen.findByText('sábado, 12 de diciembre')).toBeInTheDocument();
    const timeline = within(screen.getByRole('list', { name: 'Paradas del día' }));
    expect(timeline.queryByText('Ahora')).not.toBeInTheDocument();
    expect(timeline.queryByRole('button', { name: /paradas anteriores/ })).not.toBeInTheDocument();
  });
});

describe('opening today', () => {
  it('brings the current stop into view when it is out of sight', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, FAR_BELOW_THE_SCREEN, 300, 80),
    );
    await openLastDayAt('14:30');
    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    });
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(findTimelineItem('Mosteiro dos Jerónimos'));
  });

  it('stays where it is when the current stop is already in sight', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await openLastDayAt('14:30');
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe('the compact next stop bar', () => {
  /** An observer that says the card has scrolled up out of sight as soon as it watches it. */
  function stubCardScrolledPast() {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        private readonly onChange: IntersectionObserverCallback;
        constructor(onChange: IntersectionObserverCallback) {
          this.onChange = onChange;
        }
        observe(element: Element) {
          const entry = {
            target: element,
            isIntersecting: false,
            boundingClientRect: new DOMRect(0, -400, 300, 200),
          } as unknown as IntersectionObserverEntry;
          this.onChange([entry], this as unknown as IntersectionObserver);
        }
        disconnect() {
          return undefined;
        }
      },
    );
  }

  it('repeats the card once it has scrolled away, and leads to the stop', async () => {
    stubCardScrolledPast();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await openLastDayAt('11:30');
    const bar = within(await screen.findByRole('complementary', { name: 'Siguiente parada' }));
    expect(
      bar.getByRole('link', { name: 'Cómo llegar a Comida en Belém en Google Maps' }),
    ).toHaveAttribute('href', expect.stringMatching(/&travelmode=transit$/));

    fireEvent.click(bar.getByRole('button', { name: /^Siguiente · 12:15 Comida en Belém$/ }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(findTimelineItem('Comida en Belém'));
  });

  it('only names the stop on another day, where it is not in the timeline', async () => {
    stubCardScrolledPast();
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T11:30`) });
    const app = await openSavedLisbonTrip();
    await app.router.navigate(routes.day(app.tripId, '2026-12-12'));
    expect(await screen.findByText('sábado, 12 de diciembre')).toBeInTheDocument();
    const bar = within(screen.getByRole('complementary', { name: 'Siguiente parada' }));
    expect(bar.getByText('Comida en Belém')).toBeInTheDocument();
    expect(bar.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('«Cómo llegar» on a place', () => {
  it('during the trip, gives directions by the way the plan gets there', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: atLisbonTime(`${LAST_DAY}T09:30`) });
    const app = await openSavedLisbonTrip();
    // The LX Factory is reached by tram from breakfast.
    await app.router.navigate(routes.place(app.tripId, 'L10'));
    expect(await screen.findByRole('link', { name: 'Cómo llegar' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=LX%20Factory%2C%20Rua%20Rodrigues%20de%20Faria%20103%2C%201300-501%20Lisboa&travelmode=transit',
    );
  });
});
