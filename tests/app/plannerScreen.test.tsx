import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { loadV4Plan, type JsonObject } from '../fixtures/v4Fixture';
import { fillLisbonForm, pasteAnswer, planLisbonTrip, reachAnswerStep } from './lisbonTripSetup';
import { createFakePlaceSearch } from '../fakes/fakePlaceSearch';
import { createTestDatabase, renderApp } from './renderApp';

const FOUND_CAFE = {
  title: 'Rua Augusta 10',
  detail: '1100-053 Lisboa, Portugal',
  address: 'Rua Augusta 10, 1100-053 Lisboa, Portugal',
  coordinates: { latitude: 38.7101, longitude: -9.1372 },
};

function planWithUnlocatedRestaurant(address: string): JsonObject {
  const plan = loadV4Plan();
  const [restaurant] = plan.restaurantes as JsonObject[];
  Object.assign(restaurant ?? {}, {
    nombre: 'Café sin sitio',
    direccion: address,
    lat: null,
    lng: null,
  });
  return plan;
}

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('planning a new trip', () => {
  it('is reached from "Mis viajes"', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    expect(await screen.findByRole('heading', { name: 'Nuevo viaje' })).toBeInTheDocument();
    const steps = within(screen.getByRole('navigation', { name: 'Pasos' }));
    expect(steps.getByText(/Paso 1 de 3/).parentElement).toHaveAttribute('aria-current', 'step');
    // With no prompt prepared yet, there is no answer to paste.
    expect(steps.getByRole('button', { name: /Paso 3 de 3/ })).toBeDisabled();
  });

  it('shows in "Mis viajes" which version is loaded', async () => {
    renderApp('/');
    expect(await screen.findByText(`Wayze ${packageJson.version}`)).toBeInTheDocument();
  });

  it('points out what is missing in the form', async () => {
    renderApp('/nuevo-viaje');
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar el prompt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa los datos marcados.');
    expect(screen.getByLabelText('Destino')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Destino')).toHaveAccessibleDescription(
      /Ciudad y país.*Este dato es obligatorio/,
    );
  });

  it('goes to the first field with an error, and drops the error once it is changed', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    fireEvent.change(screen.getByLabelText('Hora de llegada'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Dirección del alojamiento'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    const arrivalTime = screen.getByLabelText('Hora de llegada');
    expect(arrivalTime).toHaveFocus();
    fireEvent.change(arrivalTime, { target: { value: '23:55' } });
    expect(arrivalTime).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByLabelText('Dirección del alojamiento')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('starts with the preferences folded, naming what is already filled in', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    const title = screen.getByText('Preferencias (opcional)');
    expect(title.closest('details')).not.toHaveAttribute('open');
    expect(title.closest('summary')).toHaveTextContent('1 día sin actividades');
  });

  it('takes the flight dates from the trip dates', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    expect(screen.getByLabelText('Fecha de llegada')).toHaveValue('2026-12-11');
    expect(screen.getByLabelText('Fecha del vuelo de vuelta')).toHaveValue('2026-12-13');
    expect(screen.queryByLabelText(/Aerolínea/)).not.toBeInTheDocument();
  });

  it('prepares the prompt from the form and copies it', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar prompt' }));
    expect(await screen.findByText(/Prompt copiado/)).toBeInTheDocument();
    const [prompt] = writeText.mock.calls[0] ?? [];
    expect(prompt).toContain('- Destino: Lisboa');
    expect(prompt).toContain('Días sin actividades (solo llegada, salida o descanso): 2026-12-11');
    expect(prompt).toContain('"formato": "wayze-plan-v4"');
  });

  it('plans a trip by car, with no airports or luggage to fill in', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    // By plane the times are the local ones of the destination, as on the ticket.
    expect(screen.getByLabelText('Hora de llegada')).toHaveAccessibleDescription(
      'En hora local del destino, la que pone tu billete.',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'En coche' }));
    expect(screen.queryByLabelText('Aeropuerto de llegada')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Equipaje' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Hora de salida')).toHaveAccessibleDescription(
      'Cuando te vas del alojamiento, en hora local del destino.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar prompt' }));
    await screen.findByText(/Prompt copiado/);
    const [prompt] = writeText.mock.calls[0] ?? [];
    expect(prompt).toContain('- Medio de transporte: coche');
    expect(prompt).not.toContain('Aeropuerto Humberto Delgado');
  });

  it('shows the prompt by hand when copying fails', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar prompt' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole<HTMLTextAreaElement>('textbox').value).toContain(
      '- Destino: Lisboa',
    );
  });

  it('leaves on cancel keeping only the form, ready to prepare the prompt again', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    await pasteAnswer(loadV4Plan());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('heading', { name: 'Mis viajes' })).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    expect(await screen.findByLabelText('Destino')).toHaveValue('Lisboa');
    expect(screen.getByRole('button', { name: /Paso 3 de 3/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    expect(await screen.findByRole('heading', { name: 'Prompt para tu IA' })).toBeInTheDocument();
  });

  it('drops the prompt when going back from it too, keeping the form', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    await fillLisbonForm();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el prompt' }));
    await screen.findByRole('heading', { name: 'Prompt para tu IA' });
    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    expect(await screen.findByLabelText('Destino')).toHaveValue('Lisboa');
    expect(screen.getByRole('button', { name: /Paso 2 de 3/ })).toBeDisabled();
  });

  it('starts with an empty form after a reset, also when coming back later', async () => {
    renderApp('/nuevo-viaje');
    await fillLisbonForm();
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('Destino')).toHaveValue('');

    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    expect(await screen.findByLabelText('Destino')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Reiniciar' })).not.toBeInTheDocument();
  });

  it('keeps what was typed when leaving and coming back without reloading', async () => {
    renderApp('/');
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    await fillLisbonForm();
    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    fireEvent.click(await screen.findByRole('link', { name: /^Planificar un viaje/ }));
    expect(await screen.findByLabelText('Destino')).toHaveValue('Lisboa');
  });

  it('validates the answer, saves the trip and opens it', async () => {
    await planLisbonTrip();
    expect(screen.getByRole('heading', { name: 'Lisboa' })).toBeInTheDocument();
  });

  it('offers a correction only when the answer has errors, and applies what the AI sends back', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    await pasteAnswer(loadV4Plan());
    await screen.findByText('Todo correcto: el viaje está listo.');
    expect(screen.getByText('Todo correcto').closest('details')).not.toHaveAttribute('open');
    expect(
      screen.queryByRole('button', { name: 'Generar prompt para corrección' }),
    ).not.toBeInTheDocument();

    const brokenPlan = loadV4Plan();
    ((brokenPlan.lugares as JsonObject[])[0] ?? {}).categoria = 'atracción';
    await pasteAnswer(brokenPlan);
    const card = await screen.findByRole('article');
    // Where it is and what was expected are there, folded.
    const detail = within(card).getByText('Detalle técnico').closest('details');
    expect(detail).not.toHaveAttribute('open');
    expect(detail).toHaveTextContent('lugares[0].categoria');
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeDisabled();

    // The correction comes before the checks, so it is seen without scrolling past them.
    const correctionButton = screen.getByRole('button', { name: 'Generar prompt para corrección' });
    const checksHeading = screen.getByRole('heading', { name: 'Comprobaciones' });
    expect(
      correctionButton.compareDocumentPosition(checksHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Generating it empties the box, which then asks for the AI's correction.
    fireEvent.click(correctionButton);
    const box = await screen.findByLabelText('Pega aquí la corrección');
    expect(writeText.mock.calls[0]?.[0]).toContain('[lugares[0].categoria]');
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription(/Se aplicará sobre el viaje/);

    // Pasted, it is applied at once to the answer, with no extra step.
    await pasteAnswer({ formato: 'wayze-correccion-v4', lugares: loadV4Plan().lugares });
    expect(await screen.findByText('Corrección aplicada: lugares.')).toBeInTheDocument();
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
    // The box now holds the whole corrected answer, not the correction.
    expect(screen.getByLabelText<HTMLTextAreaElement>('Pega aquí la respuesta').value).toContain(
      '"formato": "wayze-plan-v4"',
    );
  });

  it('offers to fill the long free stretches, and to go back to the plan as it was', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    await pasteAnswer(loadV4Plan());
    await screen.findByText('Todo correcto: el viaje está listo.');
    expect(screen.queryByText('Hay ratos largos sin planes')).not.toBeInTheDocument();

    const quietPlan = loadV4Plan();
    const saturday = (quietPlan.dias as JsonObject[])[1] ?? {};
    saturday.paradas = (saturday.paradas as JsonObject[]).slice(0, 1);
    await pasteAnswer(quietPlan);
    expect(await screen.findByText('Hay ratos largos sin planes')).toBeInTheDocument();
    expect(screen.getByText(/^sábado, 12 de diciembre: .* a 20:00$/)).toBeInTheDocument();
    // It is only a suggestion: the trip can be saved as it is.
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir más visitas a la IA' }));
    expect(await screen.findByLabelText('Pega aquí la corrección')).toHaveValue('');
    expect(writeText.mock.calls[0]?.[0]).toContain('- 2026-12-12, de ');

    // What the AI sends is worse: the plan that could be saved is still at hand.
    await pasteAnswer({ formato: 'wayze-correccion-v4', lugares: [] });
    await screen.findByRole('button', { name: 'Generar prompt para corrección' });
    fireEvent.click(screen.getByRole('button', { name: 'Volver al plan anterior' }));
    expect(await screen.findByText('Hay ratos largos sin planes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeEnabled();

    await pasteAnswer({ formato: 'wayze-correccion-v4', dias: loadV4Plan().dias });
    expect(await screen.findByText('Corrección aplicada: dias.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Hay ratos largos sin planes')).not.toBeInTheDocument();
    });
  });

  it('applies a correction pasted below the answer instead of calling it broken JSON', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    const brokenPlan = loadV4Plan();
    ((brokenPlan.lugares as JsonObject[])[0] ?? {}).categoria = 'atracción';
    const correction = { formato: 'wayze-correccion-v4', lugares: loadV4Plan().lugares };
    await pasteAnswer(
      [JSON.stringify(brokenPlan, null, 2), JSON.stringify(correction, null, 2)].join('\n\n'),
    );
    expect(await screen.findByText('Corrección aplicada: lugares.')).toBeInTheDocument();
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
  });

  it('keeps the trip being planned as a draft on the device', async () => {
    const database = createTestDatabase();
    renderApp('/nuevo-viaje', { database });
    await reachAnswerStep();
    await pasteAnswer(loadV4Plan());
    await screen.findByText('Todo correcto: el viaje está listo.');
    cleanup();

    renderApp('/nuevo-viaje', { database });
    expect(await screen.findByRole('heading', { name: 'Respuesta de la IA' })).toBeInTheDocument();
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
  });

  it('opens the answer step straight from the form once a prompt was prepared', async () => {
    const database = createTestDatabase();
    renderApp('/nuevo-viaje', { database });
    await reachAnswerStep();
    fireEvent.click(screen.getByRole('button', { name: /Paso 1 de 3/ }));
    await screen.findByRole('heading', { name: 'Datos del viaje' });
    cleanup();

    renderApp('/nuevo-viaje', { database });
    await screen.findByRole('heading', { name: 'Datos del viaje' });
    fireEvent.click(screen.getByRole('button', { name: /Paso 3 de 3/ }));
    expect(await screen.findByRole('heading', { name: 'Respuesta de la IA' })).toBeInTheDocument();
    await pasteAnswer(loadV4Plan());
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
  });

  it('starts over from an empty form, dropping the trip left half planned', async () => {
    const database = createTestDatabase();
    renderApp('/nuevo-viaje', { database });
    await reachAnswerStep();
    cleanup();

    renderApp('/nuevo-viaje', { database });
    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar' }));
    // It asks first, with the harmless choice focused.
    const question = screen.getByRole('alertdialog', {
      name: '¿Descartar este viaje y empezar de nuevo?',
    });
    expect(within(question).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    fireEvent.click(within(question).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('heading', { name: 'Respuesta de la IA' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByRole('heading', { name: 'Datos del viaje' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Destino')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Reiniciar' })).not.toBeInTheDocument();
    cleanup();

    renderApp('/nuevo-viaje', { database });
    expect(await screen.findByRole('heading', { name: 'Datos del viaje' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reiniciar' })).not.toBeInTheDocument();
  });

  it('offers no start over while there is nothing to drop', async () => {
    renderApp('/nuevo-viaje');
    expect(await screen.findByRole('heading', { name: 'Datos del viaje' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reiniciar' })).not.toBeInTheDocument();
  });

  it('forgets the draft once the trip is saved', async () => {
    const { database } = await planLisbonTrip();
    cleanup();
    renderApp('/nuevo-viaje', { database });
    await waitFor(() => {
      expect(screen.getByLabelText('Destino')).toHaveValue('');
    });
  });

  it('explains answers that are not readable JSON', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    // The comma after the format is missing, on line 4 of what was pasted.
    await pasteAnswer(
      ['Aquí tienes:', '{', '  "formato": "wayze-plan-v4"', '  "viaje": {}', '}'].join('\n'),
    );
    expect(await screen.findByText('Línea 4')).toBeInTheDocument();
    await pasteAnswer('Lo siento, no puedo hacerlo.');
    expect(await screen.findByText(/No hay ningún objeto JSON/)).toBeInTheDocument();
  });

  it('asks for the whole answer before applying a correction', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    await pasteAnswer({ formato: 'wayze-correccion-v4', avisos: [] });
    expect(await screen.findByText(/No hay una respuesta anterior/)).toBeInTheDocument();
  });

  it('shows no warnings, only a reminder to review the trip', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    const roughPlan = loadV4Plan();
    // A latitude with two decimals is only a warning.
    ((roughPlan.lugares as JsonObject[])[0] ?? {}).lat = 38.72;
    await pasteAnswer(roughPlan);
    expect(await screen.findByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
    expect(screen.getByText(/La IA puede equivocarse/)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByText(/Con avisos/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeEnabled();
  });

  it('locates by its address what the AI could not, before saving', async () => {
    const { placeSearch, searchedQueries } = createFakePlaceSearch({ addresses: [FOUND_CAFE] });
    const { dependencies } = renderApp('/nuevo-viaje', { placeSearch });
    await reachAnswerStep();
    await pasteAnswer(planWithUnlocatedRestaurant(FOUND_CAFE.address));
    expect(await screen.findByText(/La IA no había situado 1 sitio/)).toBeInTheDocument();
    expect(searchedQueries).toEqual([FOUND_CAFE.address]);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar viaje' }));
    await screen.findByRole('heading', { name: 'Lisboa' });
    const { trips } = await dependencies.tripRepository.listTrips();
    const saved = await dependencies.tripRepository.getTrip(trips[0]?.tripId ?? '');
    const restaurant = saved?.trip.restaurants[0];
    expect(restaurant?.coordinates).toEqual(FOUND_CAFE.coordinates);
    expect(restaurant?.unverifiedFields).toEqual(expect.arrayContaining(['lat', 'lng']));
  });

  it('looks up the accommodation typed by hand, or says its position is approximate', async () => {
    const plan = loadV4Plan();
    Object.assign(plan.viaje as JsonObject, { aloj_lat: null, aloj_lng: null });
    const { searchedQueries, placeSearch } = createFakePlaceSearch({ addresses: [] });
    renderApp('/nuevo-viaje', { placeSearch });
    await reachAnswerStep();
    await pasteAnswer(plan);
    expect(
      await screen.findByText(/No se ha encontrado «Rua Martim Vaz 80, Lisboa»/),
    ).toBeInTheDocument();
    expect(searchedQueries).toContain('Rua Martim Vaz 80, Lisboa');
    expect(screen.queryByText(/No saldrán en el mapa/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeEnabled();
  });

  it('says what could not be located, and lets the trip be saved', async () => {
    renderApp('/nuevo-viaje');
    await reachAnswerStep();
    await pasteAnswer(planWithUnlocatedRestaurant('Rua Inventada 3, Lisboa'));
    expect(await screen.findByText(/No saldrán en el mapa.*Café sin sitio/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar viaje' })).toBeEnabled();
  });
});
