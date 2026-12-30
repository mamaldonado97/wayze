import { expect, test } from '@playwright/test';
import { importLisbonTrip } from './importTrip';

const JERONIMOS = 'Mosteiro dos Jerónimos';
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF`;

test('keeps a PDF ticket in its reservation and opens it without a connection', async ({
  page,
  context,
}) => {
  await importLisbonTrip(page);
  await page.getByRole('link', { name: /^Reservas/ }).click();
  await page.getByRole('button', { name: `Marcar ${JERONIMOS} como reservado` }).click();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: `Añadir entrada en PDF a ${JERONIMOS}` }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: 'jeronimos.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(PDF),
  });
  await expect(page.getByRole('button', { name: 'Abrir jeronimos.pdf' })).toBeVisible();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();

  // Depending on the browser, the new tab shows the PDF or hands it over as a download.
  const openedPromise = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Abrir jeronimos.pdf' }).click();
  const opened = await openedPromise;
  expect(opened).toBeTruthy();
});
