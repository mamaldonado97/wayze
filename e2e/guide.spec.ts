import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { importLisbonTrip } from './importTrip';

const lisbonGuide = readFileSync(
  new URL('../tests/fixtures/lisboa-v4-guia.json', import.meta.url),
  'utf8',
);

test('adds the guide to a planned trip and reads it on a place', async ({ page }) => {
  await importLisbonTrip(page);

  await page
    .getByRole('navigation', { name: 'Secciones del viaje' })
    .getByRole('link', { name: 'Resumen' })
    .click();
  await page.getByRole('link', { name: /Añadir guía/ }).click();
  await page.getByRole('button', { name: 'Introducir la respuesta' }).click();
  await page.getByLabel('Pega aquí la respuesta').fill(lisbonGuide);
  await expect(page.getByText('Todo correcto: el viaje está listo.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar guía' }).click();
  await expect(page.getByText('14 lugares tienen guía.')).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Secciones del viaje' })
    .getByRole('link', { name: 'Día' })
    .click();
  await page.getByRole('tab', { name: /Día 2/ }).click();
  await page
    .getByRole('list', { name: 'Paradas del día' })
    .getByRole('link', { name: /^\d{1,2}:\d{2}\s*Graça/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Qué estás viendo' })).toBeVisible();
  await page.getByRole('button', { name: 'Leer la explicación completa' }).click();
  await expect(page.getByRole('heading', { name: 'Un poco de historia' })).toBeVisible();
});
