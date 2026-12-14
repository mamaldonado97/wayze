import { expect, test } from '@playwright/test';
import { importLisbonTrip } from './importTrip';

test('plans the Lisbon trip and walks through a day, a place, a meal and the summary', async ({
  page,
}) => {
  await importLisbonTrip(page);

  await page.getByRole('tab', { name: /Día 2/ }).click();
  const timeline = page.getByRole('list', { name: 'Paradas del día' });
  await expect(
    timeline.getByRole('link', { name: /^\d{1,2}:\d{2}\s*Castelo de São Jorge/ }),
  ).toBeVisible();

  await timeline.getByRole('link', { name: /^\d{1,2}:\d{2}\s*Castelo de São Jorge/ }).click();
  await expect(page.getByRole('heading', { name: 'Castelo de São Jorge', level: 1 })).toBeVisible();
  // A planned trip has no guide until one is added (ADR 0012, phase C), so the card is not shown.
  await expect(page.getByRole('button', { name: 'Leer la explicación completa' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Volver' }).click();

  await page.getByRole('button', { name: 'Marcar Graça como visitada' }).click();
  await expect(page.getByRole('button', { name: 'Marcar Graça como visitada' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await timeline.getByRole('link', { name: /^\d{1,2}:\d{2}\s*Desayuno en Martim Moniz/ }).click();
  await page.getByRole('button', { name: 'Elegir Doce Mila' }).click();
  // The chosen option says so on its card and has no «Elegir» button any more.
  await expect(page.getByRole('button', { name: 'Elegir Doce Mila' })).toHaveCount(0);
  await expect(
    page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Doce Mila' }) })
      .getByText('Elegida'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(timeline.getByText('Elegido: Doce Mila')).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Secciones del viaje' })
    .getByRole('link', { name: 'Resumen' })
    .click();
  await expect(page.getByRole('heading', { name: 'Presupuesto por persona' })).toBeVisible();
});
