import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

const lisbonPlan = readFileSync(
  new URL('../tests/fixtures/lisboa-v4-plan.json', import.meta.url),
  'utf8',
);

/**
 * Plans the Lisbon trip through the form and the fixture's answer, and saves
 * it on the device; leaves the page on the trip's first day.
 */
export async function importLisbonTrip(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('link', { name: 'Planificar un viaje nuevo' }).click();
  await page.getByLabel('Destino', { exact: true }).fill('Lisboa');
  await page.getByLabel('Primer día').fill('2026-12-11');
  await page.getByLabel('Último día').fill('2026-12-13');
  await page.getByLabel('Hora de llegada').fill('23:55');
  await page.getByLabel('Aeropuerto de llegada').fill('Aeropuerto Humberto Delgado (LIS)');
  await page.getByLabel('Hora del vuelo de vuelta').fill('21:45');
  await page.getByLabel('Aeropuerto de salida').fill('Aeropuerto Humberto Delgado (LIS)');
  await page.getByLabel('Dirección del alojamiento').fill('Rua Martim Vaz 80, Lisboa');
  await page.getByRole('radio', { name: 'Activo' }).check();
  await page.getByRole('button', { name: 'Preparar el prompt' }).click();
  await page.getByRole('button', { name: 'Introducir la respuesta' }).click();
  await page.getByLabel('Pega aquí la respuesta').fill(lisbonPlan);
  await expect(page.getByText('Todo correcto: el viaje está listo.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar viaje' }).click();
  await expect(page.getByRole('heading', { name: 'Lisboa', level: 1 })).toBeVisible();
}
