import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test } from '@playwright/test';

const DIST = join(import.meta.dirname, '../dist');
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
const NEW_VERSION_MARK = '<meta name="e2e-new-version">';

/** Serves the build and, once `publish` is called, a newer one with another index.html. */
async function startAppServer() {
  let isNewPublished = false;
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const fileName = pathname === '/' ? 'index.html' : pathname.slice(1);
    readFile(join(DIST, fileName)).then(
      (file) => {
        let body: Buffer | string = file;
        if (isNewPublished && fileName === 'index.html') {
          body = file.toString().replace('<head>', `<head>${NEW_VERSION_MARK}`);
        }
        if (isNewPublished && fileName === 'sw.js') {
          body = file
            .toString()
            .replace(
              /(url:"index\.html",revision:")|(revision:")(?=[^"]*",url:"index\.html")/,
              '$&new-',
            );
        }
        response.setHeader(
          'Content-Type',
          CONTENT_TYPES[extname(fileName)] ?? 'application/octet-stream',
        );
        response.setHeader('Cache-Control', 'no-cache');
        response.end(body);
      },
      () => {
        response.writeHead(404).end();
      },
    );
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  return {
    url: `http://localhost:${String((server.address() as AddressInfo).port)}/`,
    publish: () => {
      isNewPublished = true;
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

test('offers a new version to an open app and loads it when accepted', async ({ page }) => {
  const app = await startAppServer();
  try {
    await page.goto(app.url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const mark = page.locator('meta[name="e2e-new-version"]');
    const notice = page.getByText('Hay una versión nueva de Wayze.');
    await expect(notice).toBeHidden();

    app.publish();
    // As when the app comes back to the front.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(notice).toBeVisible();
    await expect(mark).toHaveCount(0);

    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(mark).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Mis viajes' })).toBeVisible();
    await expect(notice).toBeHidden();
  } finally {
    app.close();
  }
});
