# 0006 · PWA y despliegue (fase 5)

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Decisiones

### PWA

- `vite-plugin-pwa` (Workbox `generateSW`) con `registerType: 'prompt'`. Una versión nueva se descarga en segundo plano y espera. `UpdateNotice` avisa («Hay una versión nueva de Wayze», con «Ahora no» y «Actualizar»); si no se acepta, se usa al cerrar y volver a abrir la app. Nunca se recarga sola, porque puede haber algo a medio escribir (hasta la v3.7.0, con `autoUpdate`, sí lo hacía). Se busca al abrir la app, al volver a ella, al recuperar la conexión y cada 10 minutos (`src/app/appUpdates.ts`).
- **Precaché:** todo el build (HTML, JS, CSS, iconos y las fuentes `woff2` autoalojadas), unos 1,3 MB. Las rutas profundas sin conexión las sirve `index.html` (`navigateFallback`). Los viajes vienen de IndexedDB.
- **Teselas del mapa:** se guardan solo las que ya se han visto (`CacheFirst`, 600 como máximo, 7 días). Nada se descarga por adelantado, como pide la política de uso de OpenStreetMap.
  - Los 7 días coinciden con lo que su servidor permite servir desde caché (`stale-while-revalidate` y `stale-if-error` = 604800 s).
  - Las teselas se piden con CORS (`crossOrigin`); OSM responde `Access-Control-Allow-Origin: *`. Así se guardan como respuestas normales y no opacas, que en Chrome ocupan varios MB de cuota cada una.
- **Google no se cachea:** sus scripts y sus API siempre van a la red.
- **Iconos:** los SVG de Wayzi (`public/wayzi-app-icon.svg` y, para 16 y 32 px, `public/wayzi-mini.svg`), de los que `npm run icons` genera los PNG (favicons 16 y 32, 192, 512, maskable 512 con zona segura y `apple-touch-icon` 180). Para pintarlos se usa el Chromium de Playwright, así que no hace falta ninguna librería de imágenes.
- **Instalar:** en Mis viajes aparece un aviso para instalar la app.
  - En Chrome/Android captura `beforeinstallprompt` y ofrece el botón **Instalar**.
  - En iOS, que no tiene ese evento, explica "Compartir → Añadir a pantalla de inicio".
  - Si ya está instalada o se descarta, no vuelve a salir.

### Despliegue: GitHub Pages (v1; sustituido en la v2 por Firebase Hosting, ver abajo)

- **Elegido** porque el repositorio ya está en GitHub, es gratis, no hace falta otra cuenta y despliega con el mismo GitHub Actions que la CI. **Descartado Vercel:** daría previsualizaciones por rama y reescrituras de rutas, pero exige otra cuenta y otra configuración. Para una app estática de uso personal no compensa.
- **Workflow `deploy.yml`:**
  1. En cada push a `main`, pasa lint, tipos y tests.
  2. Compila con `VITE_BASE_PATH=/<repositorio>/`.
  3. Copia `index.html` como `404.html` para que los enlaces profundos funcionen en la primera visita (Pages no tiene reescrituras).
  4. Publica.
- **Credenciales de Google:** se pasan como **variables del repositorio**, no como secretos. Acaban en el bundle público igualmente; su protección son los orígenes autorizados del ID de cliente y las restricciones de la clave de API.

### Despliegue en la v2: Firebase Hosting

- **Por qué cambia:** el login de Firebase solo admite dominios autorizados, y en un iPhone con la app instalada el login por redirección necesita que la app y Firebase compartan dominio. Hosting sirve la app en `web.app`, que ya es un dominio de Firebase. Además tiene reescrituras: los enlaces profundos (`/unirse/…`) funcionan sin el truco del `404.html`.
- **`firebase.json`:** sirve `dist`, reescribe todas las rutas a `index.html`, guarda en caché un año los archivos con hash (`/assets/**`) y nunca el service worker, el manifest ni `index.html`, para que una versión nueva llegue en la siguiente visita.
- **Workflow `deploy.yml`:** en cada push a `main` pasa antes todas las comprobaciones de `ci.yml` (desde el 2026-12-29 también los e2e y los tests de reglas, que hasta entonces no impedían publicar), compila con las variables `VITE_FIREBASE_*` del repositorio y publica Hosting y reglas con `firebase-tools` (ya era una dependencia) y la cuenta de servicio del secreto `FIREBASE_SERVICE_ACCOUNT`. Si falta algo, falla antes de publicar.
- **Ramas:** `main` es la versión publicada; el trabajo se hace en `develop`.
- GitHub Pages queda retirado.

### Tests de extremo a extremo

- Playwright, sobre el build de producción (`vite preview`) en un Chromium con tamaño de móvil (Pixel 7) y con Google desactivado. Hay tres tests:
  - el recorrido completo;
  - abrir la app **sin conexión** con el service worker;
  - que la app sea **instalable** (manifest, iconos y service worker).
- La CI los ejecuta en un job aparte.

### Lighthouse

Lighthouse 12 (2024) eliminó la categoría PWA, así que el criterio "Lighthouse PWA en verde" ya no se puede medir. La instalabilidad se comprueba con el test de Playwright y en Chrome DevTools → Application → Manifest. Lighthouse sigue sirviendo para rendimiento y accesibilidad.

## Consecuencias

- v1: había que habilitar Pages con origen "GitHub Actions". v2: hay que configurar las variables y el secreto de GitHub (`docs/firebase-setup.md`, paso 8) y desactivar Pages.
- `npm audit` avisa de 4 vulnerabilidades moderadas en `workbox-build` → `glob` → `minimatch`. Son dependencias que solo se usan al compilar y no llegan a la app. No se fuerza la corrección porque bajaría de versión el plugin.
