import { expect, test } from '@playwright/test';
import { importLisbonTrip } from './importTrip';

test('opens without a connection once it has been visited', async ({ page, context }) => {
  await importLisbonTrip(page);
  // Wait until the service worker controls the page, as it will on any later visit.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  const tripUrl = page.url();

  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis viajes' })).toBeVisible();
  await page.goto(tripUrl);
  await expect(page.getByRole('heading', { name: 'Lisboa', level: 1 })).toBeVisible();
  await expect(page.getByText(/Sin conexión · datos del/)).toBeVisible();
  await page.getByRole('tab', { name: /Día 3/ }).click();
  await expect(
    page.getByRole('link', { name: /^\d{1,2}:\d{2}\s*Mosteiro dos Jerónimos/ }),
  ).toBeVisible();
});
