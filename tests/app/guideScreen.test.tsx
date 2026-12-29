import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTripDocumentText } from '../../src/features/import';
import { ANA, createFakeAccountServices, FakeAccountSession, LUIS } from '../fakes/fakeAccount';
import { FakeCloud, newCloudTrip } from '../fakes/fakeCloud';
import { loadV4GuideEntries, loadV4Plan, loadV4RequestValue } from '../fixtures/v4Fixture';
import { planLisbonTrip } from './lisbonTripSetup';
import { renderApp } from './renderApp';
import { stopLinkName } from './stopLink';

const writeText = vi.fn<(text: string) => Promise<void>>();
const TRIP_ID = 'ana-trip';

beforeEach(() => {
  // Before the trip starts: the guide is no longer offered once it is over.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-28T10:00:00Z') });
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

function getBottomNav() {
  return within(screen.getByRole('navigation', { name: 'Secciones del viaje' }));
}

function guideAnswer(): string {
  return JSON.stringify({ formato: 'wayze-guia-v4', guia: loadV4GuideEntries() }, null, 2);
}

async function openSummary() {
  fireEvent.click(getBottomNav().getByRole('link', { name: 'Resumen' }));
  await screen.findByRole('heading', { name: 'Resumen' });
}

async function pasteGuide(answer: string) {
  fireEvent.change(await screen.findByRole('textbox', { name: /^Pega aquí/ }), {
    target: { value: answer },
  });
}

describe('adding the guide to a planned trip', () => {
  it('goes from the summary to the guide prompt and back with the guide saved', async () => {
    await planLisbonTrip();
    await openSummary();
    expect(screen.getByText(/Este viaje aún no tiene guía/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: /^Añadir guía/ }));

    expect(
      await screen.findByRole('heading', { name: 'Guía de los lugares', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Paso 1 de 2')).toBeInTheDocument();
    expect(screen.getByText(/explicación de 14 lugares/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar prompt' }));
    expect(await screen.findByText(/Prompt copiado/)).toBeInTheDocument();
    expect(writeText.mock.calls[0]?.[0]).toContain('"formato": "wayze-guia-v4"');

    fireEvent.click(screen.getByRole('button', { name: 'Introducir la respuesta' }));
    await pasteGuide(guideAnswer());
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar guía' }));

    expect(await screen.findByText('14 lugares tienen guía.')).toBeInTheDocument();
    const guideSection = within(screen.getByRole('region', { name: 'Guía de los lugares' }));
    expect(
      guideSection.getByRole('link', { name: /^Volver a generar la guía/ }),
    ).toBeInTheDocument();

    fireEvent.click(getBottomNav().getByRole('link', { name: 'Día' }));
    fireEvent.click(await screen.findByRole('tab', { name: /Día 2/ }));
    expect(screen.queryByText('Lleva un guía contigo')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('link', { name: stopLinkName('Graça') }));
    expect(await screen.findByRole('heading', { name: 'Qué estás viendo' })).toBeInTheDocument();
  });

  it('keeps the pasted answer as a draft, and offers a correction when places are missing', async () => {
    await planLisbonTrip();
    await openSummary();
    fireEvent.click(screen.getByRole('link', { name: /^Añadir guía/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Introducir la respuesta' }));
    await pasteGuide(
      JSON.stringify({ formato: 'wayze-guia-v4', guia: loadV4GuideEntries().slice(1) }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('button', { name: 'Copiar prompt' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Introducir la respuesta' }));
    expect(await screen.findByLabelText('Pega aquí la respuesta')).toHaveValue(
      JSON.stringify({ formato: 'wayze-guia-v4', guia: loadV4GuideEntries().slice(1) }),
    );

    // Generating the correction empties the box, which then asks for the corrected guide.
    fireEvent.click(await screen.findByRole('button', { name: 'Generar prompt para corrección' }));
    const box = await screen.findByLabelText('Pega aquí la guía corregida');
    expect(writeText.mock.calls[0]?.[0]).toContain('vuelve a enviar la guía completa');
    expect(box).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Guardar guía' })).toBeDisabled();
  });

  it('offers the guide as soon as the trip is saved, until it is turned down', async () => {
    await planLisbonTrip();
    const invitation = within(screen.getByRole('complementary', { name: 'Lleva un guía contigo' }));
    expect(invitation.getByRole('link', { name: 'Añadir guía' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/guia$/),
    );
    fireEvent.click(invitation.getByRole('button', { name: 'Ahora no' }));
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    expect(
      screen.queryByRole('complementary', { name: 'Lleva un guía contigo' }),
    ).not.toBeInTheDocument();

    // It is still at hand among the essentials of the summary.
    await openSummary();
    const essentials = within(screen.getByRole('region', { name: 'Lo esencial' }));
    expect(essentials.getByRole('link', { name: /^Añadir guía/ })).toBeInTheDocument();
  });

  it('no longer offers the guide on the day once the trip is over', async () => {
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    await planLisbonTrip();
    expect(screen.getByRole('tab', { name: /Día 2/ })).toBeInTheDocument();
    expect(screen.queryByText('Lleva un guía contigo')).not.toBeInTheDocument();
  });

  it('points to the guide from a place that has none yet', async () => {
    await planLisbonTrip();
    fireEvent.click(screen.getByRole('tab', { name: /Día 2/ }));
    fireEvent.click(await screen.findByRole('link', { name: stopLinkName('Graça') }));
    expect(await screen.findByText(/Este viaje aún no tiene guía/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Añadir guía' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/guia$/),
    );
  });
});

describe('the guide on a trip shared with someone else', () => {
  function renderSharedTrip(path: string) {
    const cloud = new FakeCloud();
    const withoutGuide = buildTripDocumentText({
      request: loadV4RequestValue(),
      plan: loadV4Plan(),
    });
    cloud.addTrip(TRIP_ID, newCloudTrip(ANA, withoutGuide));
    cloud.changeElsewhere(TRIP_ID, (trip) => trip.members.set(LUIS.email, 'writer'));
    const session = new FakeAccountSession({ status: 'signedIn', user: LUIS });
    const { services } = createFakeAccountServices({ session, cloud });
    renderApp(path, { accountServices: services });
  }

  it('is not offered to someone who is not the owner', async () => {
    renderSharedTrip(`/viaje/${TRIP_ID}/resumen`);
    await screen.findByRole('heading', { name: 'Resumen' });
    expect(screen.queryByRole('link', { name: /^Añadir guía/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Este viaje aún no tiene guía/)).not.toBeInTheDocument();
  });

  it('explains that only the owner can add it', async () => {
    renderSharedTrip(`/viaje/${TRIP_ID}/guia`);
    expect(
      await screen.findByText('Solo quien creó el viaje puede añadir su guía.'),
    ).toBeInTheDocument();
  });
});
