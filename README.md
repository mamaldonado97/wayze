# Wayze

Aplicación web instalable (PWA), pensada para el móvil, para **llevar el itinerario de un viaje**.

1. En la app se rellena un formulario con el viaje (destino, fechas, vuelos, alojamiento, ritmo y preferencias) y la app prepara un prompt.
2. Ese prompt se pega en cualquier asistente de IA con búsqueda web, que devuelve el plan en JSON. Se pega la respuesta en la app, que la valida a fondo, ayuda a pedir correcciones y guarda el viaje en la cuenta del usuario (o solo en el dispositivo, sin cuenta).
3. La app muestra el viaje día a día: paradas con explicación de guía, comidas, mapa y resumen.
4. El viaje se comparte por correo o con un enlace, y funciona sin conexión.

Se entra con Google. Las cuentas y los viajes están en Firebase (Authentication y Firestore); quién puede ver o cambiar cada viaje lo deciden las reglas de [`firestore.rules`](firestore.rules). La especificación de la v1 está en [`INICIO-PROYECTO.md`](INICIO-PROYECTO.md).

## Requisitos

- Node.js 22 o superior (la CI usa la versión de [`.nvmrc`](.nvmrc)).
- npm.

## Arrancar

```bash
npm install
cp .env.example .env.local   # configuración de Firebase: ver docs/firebase-setup.md
npm run dev                  # http://localhost:5173
```

## Scripts

| Script                  | Qué hace                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `npm run dev`           | Servidor de desarrollo de Vite                                                         |
| `npm run build`         | Comprobación de tipos y build de producción en `dist/`                                 |
| `npm run preview`       | Sirve el build de producción                                                           |
| `npm run lint`          | ESLint (estricto, con reglas de arquitectura), sin avisos                              |
| `npm run typecheck`     | TypeScript sin emitir                                                                  |
| `npm test`              | Tests con Vitest                                                                       |
| `npm run test:watch`    | Tests en modo observación                                                              |
| `npm run test:coverage` | Tests con cobertura (mínimo 90 % en `domain/` y `features/import/`)                    |
| `npm run format`        | Formatea con Prettier                                                                  |
| `npm run test:e2e`      | Tests de Playwright sobre el build (la primera vez: `npx playwright install chromium`) |
| `npm run deploy`        | Build y publicación en Firebase Hosting, con las reglas de Firestore                   |
| `npm run icons`         | Regenera los iconos PNG a partir de los SVG de Wayzi en `public/`                      |
| `npm run format:check`  | Comprueba el formato sin cambiar archivos                                              |
| `npm run test:rules`    | Prueba `firestore.rules` y el acceso a Firestore con el emulador (necesita Java 21)    |

El hook `pre-commit` de Husky ejecuta lint-staged, `typecheck` y `test`. La CI de GitHub Actions ejecuta formato, lint, tipos, tests con cobertura y build en cada push y PR.

## Estructura

```
src/
  app/             arranque, router, providers y layout
  domain/          modelo y reglas de negocio puras (sin React ni Google)
  schema/          fuente única del formato del viaje (contratos JSON v4)
  features/        una carpeta por funcionalidad; solo se importa su index.ts
  infrastructure/  Firebase (cuentas y Firestore) e IndexedDB
  shared/          UI genérica, hooks, textos (i18n/es.ts) y utilidades
tests/fixtures/    respuestas de la IA válidas e inválidas
docs/adr/          decisiones de arquitectura
```

## Publicación e instalación

La app está publicada en **https://wayze-e29f8.web.app** (Firebase Hosting). Cada push a `main` la vuelve a publicar (`.github/workflows/deploy.yml`) si pasan todas las comprobaciones de `ci.yml`, y `npm run deploy` lo hace desde tu ordenador, sin comprobarlas. Las mejoras se hacen en la rama `develop` y pasan a `main` cuando una versión está lista. Es una PWA: se instala en Android desde el aviso de "Mis viajes" y en iPhone con Safari → Compartir → "Añadir a pantalla de inicio", y funciona sin conexión. Los pasos de configuración de Firebase están en [`docs/firebase-setup.md`](docs/firebase-setup.md).

Las normas de código están en [`CLAUDE.md`](CLAUDE.md).
