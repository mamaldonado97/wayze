import { expect, test } from '@playwright/test';
import { importLisbonTrip } from './importTrip';

test('works under the security headers of the published app, without anything blocked', async ({
  page,
}) => {
  const blockedMessages: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) {
      blockedMessages.push(message.text());
    }
  });
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");

  await importLisbonTrip(page);
  // The map is what asks other sites for the most: its tiles come from OpenStreetMap.
  const tileRequest = page.waitForRequest(/tile\.openstreetmap\.org/);
  await page.getByRole('link', { name: 'Mapa' }).click();
  await tileRequest;
  await expect(page.getByRole('list', { name: 'Paradas en el mapa' })).toBeVisible();
  expect(blockedMessages).toEqual([]);
});
