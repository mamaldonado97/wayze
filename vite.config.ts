/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import firebaseConfig from './firebase.json' with { type: 'json' };
import packageJson from './package.json' with { type: 'json' };

const COVERAGE_THRESHOLD_PERCENT = 90;
const SECONDS_PER_DAY = 86_400;
// OpenStreetMap's tiles allow serving a stale copy for 7 days (stale-while-revalidate and
// stale-if-error = 604800 s); keeping viewed tiles that long covers a trip without re-downloading.
// The entry limit keeps the cache to a few tens of MB.
const MAP_TILE_CACHE_DAYS = 7;
const MAP_TILE_CACHE_ENTRIES = 600;
const HTTP_OK = 200;

/** Where the app is served from: `/` locally, `/easytravel/` on GitHub Pages (set in the deploy workflow). */
const basePath = process.env.VITE_BASE_PATH ?? '/';

/** The security headers Firebase Hosting sends with every file, so `vite preview` and the e2e tests run under them too. */
const SECURITY_POLICY_HEADER = 'Content-Security-Policy';

function readSecurityHeaders(): Record<string, string> {
  const rule = firebaseConfig.hosting.headers.find(({ headers }) =>
    headers.some(({ key }) => key === SECURITY_POLICY_HEADER),
  );
  if (rule === undefined) {
    throw new Error('firebase.json has no security headers');
  }
  return Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
}

function createPwaPlugin(): PluginOption {
  return VitePWA({
    // A new version waits until the person accepts it (src/app/appUpdates.ts).
    registerType: 'prompt',
    injectRegister: false,
    includeAssets: ['wayzi-mini.svg', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon.png'],
    manifest: {
      name: 'Wayze',
      short_name: 'Wayze',
      description: 'El itinerario de tu viaje, día a día, también sin conexión.',
      lang: 'es',
      start_url: basePath,
      scope: basePath,
      display: 'standalone',
      orientation: 'portrait',
      // The ivory background of the app (--color-background in src/app/styles.css).
      background_color: '#F6F5EF',
      theme_color: '#F6F5EF',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // The first visit already works offline, and can be updated, without reloading.
      clientsClaim: true,
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      navigateFallback: `${basePath}index.html`,
      // Firebase Hosting's reserved URLs, such as the sign-in handler (/__/auth/handler), must
      // reach the network: answered with the app's index.html, an iPhone home-screen sign-in loops.
      navigateFallbackDenylist: [/^\/__\//],
      // Google's scripts and APIs are not listed here, so they always go to the network.
      runtimeCaching: [
        {
          // Only tiles that were already viewed are kept; nothing is downloaded ahead of time.
          urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
          handler: 'CacheFirst',
          options: {
            cacheName: 'openstreetmap-tiles',
            expiration: {
              maxEntries: MAP_TILE_CACHE_ENTRIES,
              maxAgeSeconds: MAP_TILE_CACHE_DAYS * SECONDS_PER_DAY,
            },
            cacheableResponse: { statuses: [HTTP_OK] },
          },
        },
      ],
    },
  });
}

export default defineConfig(({ mode }) => ({
  base: basePath,
  // Shown in «Mis viajes», to know which version a device has loaded.
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(packageJson.version) },
  plugins: [react(), mode === 'test' ? null : createPwaPlugin()],
  preview: { headers: readSecurityHeaders() },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    // Security rules tests need the Firestore emulator: `npm run test:rules`.
    exclude: ['tests/firestore/**', 'node_modules/**'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/index.ts', 'src/app/main.tsx'],
      thresholds: {
        'src/domain/**': {
          statements: COVERAGE_THRESHOLD_PERCENT,
          branches: COVERAGE_THRESHOLD_PERCENT,
          functions: COVERAGE_THRESHOLD_PERCENT,
          lines: COVERAGE_THRESHOLD_PERCENT,
        },
        'src/features/import/**': {
          statements: COVERAGE_THRESHOLD_PERCENT,
          branches: COVERAGE_THRESHOLD_PERCENT,
          functions: COVERAGE_THRESHOLD_PERCENT,
          lines: COVERAGE_THRESHOLD_PERCENT,
        },
      },
    },
  },
}));
