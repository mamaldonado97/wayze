# CLAUDE.md

Guía para las sesiones de Claude Code en este repositorio. La especificación inicial es [`INICIO-PROYECTO.md`](INICIO-PROYECTO.md); el formato del viaje y el prompt los definen los contratos de `src/schema/v4/` y el planificador (ver [ADR 0012](docs/adr/0012-trip-planning-v4.md)). El formato v3 (CSV) ya no existe.

## Cómo trabajar

- Sigue el plan por fases (sección 12 de `INICIO-PROYECTO.md`) y **para al final de cada fase** con un resumen: qué se ha hecho, cómo probarlo, qué queda pendiente y qué decisiones se han tomado.
- No cambies las decisiones de la sección 2 sin preguntar. Si algo es ambiguo, pregunta; si es menor, toma la opción más simple y anótala en el resumen.
- **No añadas dependencias** fuera de la lista de la sección 3 sin explicar antes por qué y qué alternativas se han descartado.
- No borres ni reescribas tests para que pasen: arregla el código o explica por qué el test estaba mal.
- Nada de credenciales en el código ni en los commits (`.env.local` está ignorado).
- Mantén este archivo al día cuando cambie una convención.

## Comandos

- `npm run lint` · `npm run typecheck` · `npm test` · `npm run test:coverage` · `npm run build` · `npm run format`
- Antes de cada commit tienen que pasar `lint`, `typecheck` y `test` (lo hace el hook de Husky).

## Normas de código (obligatorias)

### Idioma

- Identificadores, comentarios y commits en **inglés**.
- Textos de la interfaz en **español**, siempre en `src/shared/i18n/es.ts`, nunca escritos dentro de los componentes.
- Los campos del JSON que escribe la IA están en español (vienen del prompt) y se traducen a propiedades en inglés **solo** en `src/schema/` (`deriveTrip`, `toTripRequest`, `serializeTripRequest`).

### Nombres

- Descriptivos, sin abreviaturas: `calculateArrivalDeadline`, no `calcArr`; `itineraryStop`, no `it` ni `s`.
- Funciones empiezan por verbo (`parseImportText`, `isOpenAt`).
- Booleanos empiezan por `is`, `has`, `can` o `should`.
- Componentes React: sustantivo en PascalCase, uno por archivo, archivo con el mismo nombre.
- Nada de números ni cadenas mágicas: constantes con nombre (`AIRPORT_BUFFER_MINUTES = 120`).

### Funciones y módulos

- Funciones pequeñas con una responsabilidad; más de ~40 líneas → dividir.
- Más de 3 parámetros → objeto de parámetros con tipo propio (ESLint lo exige).
- Lógica de negocio en **funciones puras** en `domain/` o en `features/*/model/`. Los componentes solo presentan; la lógica va en hooks o en el dominio.
- Prohibido `any`. En las fronteras (usuario, Google, IndexedDB) se recibe `unknown` y se valida con Zod.
- Los fallos esperables devuelven `Result` (`src/shared/lib/result.ts`: `succeed` / `fail`) en lugar de lanzar excepciones. `assertNever` para switches exhaustivos.

### Arquitectura (la hace cumplir `eslint-plugin-boundaries`)

- `features/<x>` solo se importa desde fuera a través de `features/<x>/index.ts`. Lo mismo para `domain/<x>`, `schema/`, `infrastructure/<x>` y `shared/<x>`.
- Dependencias permitidas:
  - `app` → feature, domain, schema, infrastructure, shared
  - `feature` → otras features (su `index.ts`), domain, schema, infrastructure, shared
  - `infrastructure` → domain, schema, shared
  - `schema` → domain, shared
  - `domain` → domain, shared
  - `shared` → shared
- `domain/` y `schema/` no pueden importar React, TanStack, Dexie, Leaflet ni nada de Google.
- Toda llamada a Google va detrás de una interfaz (`TripRepository`, `SpreadsheetGateway`, `DriveGateway`) para poder simularla.

### Legibilidad y accesibilidad

- Comentarios solo para el **porqué**. JSDoc en las funciones públicas de `domain/` y `features/import/`.
- `<button>` y `<a>` reales, `aria-label` en botones de solo icono, contraste AA, objetivos táctiles ≥ 44 px.

### Formato del viaje e importación (ver [docs/adr/0012-trip-planning-v4.md](docs/adr/0012-trip-planning-v4.md))

- La IA responde en JSON. Los contratos están en `src/schema/v4/` (`defineJsonRecord`): `requestContract` (el formulario), `planContract` (la respuesta al prompt del viaje) y `guideContract` (la guía opcional).
- La IA solo escribe lo que hay que investigar o decidir. Todo lo calculable (horas de fin, día de la semana, amanecer y atardecer, enlaces de mapas, distancias, antelación del aeropuerto…) lo calcula `deriveTrip` al leer el viaje, con funciones puras de `domain/`. No añadas al contrato campos que la app pueda calcular.
- Los tramos a pie más cortos que la regla del prompt (con `terreno` `cuestas`, un 25 % más) los alarga `deriveTrip`, pero solo hasta donde lo permitan las horas fijas y la salida ([ADR 0019](docs/adr/0019-walking-times.md)).
- La lectura es tolerante (`jsonFormats.ts`): mayúsculas y acentos en las enumeraciones, `"si"` o `true`, coma decimal, campos omitidos… Lo que se puede arreglar sin preguntar a la IA no es un error.
- Cada columna es `required`, `optional` o `unverifiable` (puede ir vacía solo si está en `campos_sin_verificar`).
- Las coordenadas de un lugar o restaurante pueden faltar ([ADR 0025](docs/adr/0025-missing-locations.md)): `coordinates` es entonces `undefined`. Al pegar la respuesta, `useMissingLocations` las busca por la dirección; ante la duda, el sitio se queda sin posición y se dice.
- Los ratos largos sin planes (`findIdleGaps`) no son una incidencia: se avisa al pegar la respuesta y se ofrece pedir más visitas a la IA, sin impedir guardar.
- Las incidencias llevan `path` (la ruta en el JSON). Las reglas de negocio trabajan sobre el `Trip` del dominio y se localizan con el `RowPathIndex` de `deriveTrip`.
- Los códigos de incidencia, su capa y su gravedad están en `ISSUE_CODE_DEFINITIONS` (`src/features/import/model/validationIssue.ts`). Un código nuevo necesita su fixture en `tests/fixtures/invalidV4Fixtures.ts` (si no, no compila) y su mensaje en `es.ts`.
- Un viaje se guarda como documento JSON (`buildTripDocumentText`: formulario, plan y guía) y se lee con `parseStoredTrip`, que lo vuelve a validar y a calcular.
- El planificador (`features/planner`, ruta `/nuevo-viaje`) tiene tres pasos: formulario, prompt y respuesta. El prompt lo genera `buildTripPrompt` a partir de los contratos v4 (`planFieldGuide.ts` añade una pista por campo, tipada por registro). Su texto está en español dentro de `features/planner/model/prompt/` y no en `es.ts`, porque es el contrato con la IA. `tests/tripPrompt.test.ts` lo fija con una instantánea: si cambia, revisa el diff antes de actualizarla.
- Se viaja en avión o en coche (`medio_transporte`, [ADR 0013](docs/adr/0013-travel-by-car.md)). `TripRequest.travel` y `TripOverview.travel` son uniones por `mode`: lee los aeropuertos solo tras comprobar `mode === 'flight'`. En coche, `llegada` y `salida` son en el alojamiento; usa `isAirportStop` y `getDepartureBufferMinutes` en lugar de dar por hecho que hay aeropuerto. Entre paradas se puede ir en coche (`traslado_modo` `coche`, [ADR 0028](docs/adr/0028-car-between-stops.md)): el prompt solo lo ofrece en los viajes en coche, y al reajustar el día ese tramo nunca pasa a ser a pie.
- La antelación en el aeropuerto es de 120 min, o 180 con control de pasaportes ([ADR 0026](docs/adr/0026-airport-buffer.md)). `control_pasaportes` lo deduce el formulario del país del aeropuerto de salida (`expectsPassportControl`) y se puede cambiar. Un viaje guardado sin ese dato conserva la regla antigua (90/120 según el equipaje): si no, dejaría de validar y no se abriría.
- Un viaje de un solo día (`isDayTrip`) no tiene alojamiento ([ADR 0014](docs/adr/0014-day-trips.md)): `accommodationAddress` es `undefined`. En coche, el ancla `ALOJAMIENTO` es entonces el punto de llegada opcional (`startingPointAddress`) o un aparcamiento que elige la IA. Pregunta a `getTripBase` dónde empieza y acaba cada día, y usa `getTripBaseAddress` y `getAccommodationPlaceQuery` en lugar de leer las direcciones.
- Los aeropuertos y las direcciones del formulario se sugieren al escribir ([ADR 0015](docs/adr/0015-place-suggestions.md)), a través de `PlaceSearch` (`domain/places`): aeropuertos de la lista incluida (`npm run airports` la regenera; no la formatees con Prettier) y direcciones de Photon. El texto escrito siempre vale. Las coordenadas de la sugerencia elegida van en `TripRequest.baseCoordinates` y se descartan al editar el texto. Los tests usan `tests/fakes/fakePlaceSearch.ts` y nunca llaman a Photon.
- En el formulario, las preferencias van plegadas (`CollapsibleFormSection`) y `buildPreferencesSummary` dice qué hay dentro. Solo se pliega lo que no puede tener errores: al enviar, el foco va al primer campo con error. Los campos de texto miden al menos 16 px; con menos, el iPhone amplía la página al enfocarlos.
- El paso de la respuesta es `PlanImportPanel` (`features/import`). El borrador del planificador se guarda con `savePlannerDraft` y se retoma en el paso en que se dejó; solo se borra al guardar el viaje o con «Reiniciar». «Cancelar» y la flecha de volver salen del planificador y solo conservan el formulario (`keepOnlyForm`): el prompt y la respuesta se descartan. Al pulsar «Generar prompt para corrección» la caja se vacía y lo que se pegue se aplica sobre la respuesta guardada (`resolvePastedPlanText`, que también acepta correcciones pegadas debajo de la respuesta). `usePlannerDraft` no se queda en la caché (`gcTime: 0`): cada visita lee el borrador guardado.
- Lo que solo sirve a la IA (la ruta en el JSON, lo recibido y lo esperado) y la lista de comprobaciones van plegados en un `Disclosure`. `CopyPromptStep` no numera sus partes: ya lo hace la pantalla que lo contiene.
- La guía es opcional y se añade a un viaje guardado (`features/guide`, ruta `/viaje/:id/guia`): `buildGuidePrompt`, `GuideImportPanel` y `validateGuideText`. Como es opcional, hay que ofrecerla donde se vea: `GuideInvitation` en Día, desde que se guarda el viaje, y «Añadir guía» en «Lo esencial» mientras falte. Se guarda con `TripRepository.replaceTripSource`. Solo puede hacerlo quien `canReplaceTripContent`. `tests/guide.test.ts` fija su prompt con una instantánea.

### Pantallas y datos (ver [docs/adr/0003-local-trips-and-screens.md](docs/adr/0003-local-trips-and-screens.md))

- Las pantallas leen y guardan viajes solo a través de `TripRepository` (`useTripRepository` y los hooks de `features/trips`). Nunca acceden a Dexie ni a Firestore directamente.
- Las dependencias reales se montan en `src/app/appDependencies.ts`. En los tests se monta la app con `tests/app/renderApp.tsx`, que usa un router en memoria y una base de datos IndexedDB falsa nueva en cada test.
- Nada se pierde ni falla en silencio ([ADR 0020](docs/adr/0020-no-silent-data-loss.md)): `listTrips` devuelve también los viajes que ya no validan (`unreadableTrips`); una mutación que pinta el cambio antes de guardarlo lleva `meta: REPORTS_SAVE_FAILURE`; y un viaje del dispositivo solo se borra cuando `uploadTrip` confirma que el servidor lo tiene. Una pantalla que falla muestra `ScreenError`.
- La primera carga se mantiene ligera ([ADR 0021](docs/adr/0021-lighter-first-load.md)): las pantallas ocasionales se exportan con `lazy` desde el `index.ts` de su módulo y Firestore solo se importa desde `accountTripStore.ts`, con sesión iniciada (`loadTripStore`). Un archivo que haga algo solo con importarse va en `sideEffects` de `package.json`.
- «Mis viajes» destaca un viaje, el que está en curso o el más próximo, y ordena el resto (`buildTripsView`, [ADR 0023](docs/adr/0023-trips-home-and-share-link.md)). Lo que se hace poco (cerrar sesión, borrar) va en un `MenuButton`. Un enlace compartido se abre sin pasar por la bienvenida (`RootLayout`). Lo que no se encuentra usa `WayziStatus`; `ErrorState` es para lo que falla.
- Una pantalla que use el ancho del ordenador lleva `data-wide-screen` en su `<main>`; las demás siguen en la columna de `--content-width`.
- Las URLs se construyen con `routes` (`src/shared/lib/routes.ts`), nunca a mano.
- Las fechas, el dinero, las duraciones y las distancias se formatean con `src/shared/i18n/formatters.ts`.
- Las horas del viaje son siempre las del destino (`zona_horaria`): la hora actual se pasa a esa zona con `getLocalDateTimeInZone`, nunca se compara con la del dispositivo. `TimeZoneNotice` avisa cuando el reloj del dispositivo es otro. Los tests fijan el dispositivo en UTC (`tests/setup.ts`).
- Los precios de un viaje en otra moneda llevan su equivalencia en euros ([ADR 0027](docs/adr/0027-prices-in-euros.md)): usa `formatMoneyInEuros` y `formatMoneyRangeInEuros` con `trip.overview`. El cambio (`tipo_cambio_eur`, unidades por euro) lo escribe la IA, nunca es un error, y se corrige en el Resumen (`replaceExchangeRate`). Donde no cabe (los datos del Día y las partes del presupuesto) va solo la moneda local.
- Los estilos van en CSS Modules junto a cada componente y usan las variables de `src/app/styles.css`.
- La lógica de cada pantalla va en una función pura `build…View` dentro de `model/`, y el componente solo la pinta.
- En las paradas del Día solo se etiqueta lo que cambia qué hacer (`getNotableStopTag`): «De pago» y «Exterior», no «Gratis» ni «Comida». El círculo de visitada va vacío mientras está pendiente.
- En el mapa solo hay dos colores, visitas y comidas, también con distinta forma (`MapPointTone`); los extremos del día llevan icono.
- El Resumen es un panel de un vistazo: los textos largos no van en la pantalla, sino en un `TopicView` (`summaryTopics.ts`) que se abre en un panel inferior ([ADR 0018](docs/adr/0018-lighter-summary.md)). La tarjeta o el pase que conviene es una opción de `transporte` recomendada (`tarjeta` o `pase turístico`), con `nombre` y `donde_conseguirlo` opcionales.

### PWA y despliegue (ver [docs/adr/0006-pwa-and-deployment.md](docs/adr/0006-pwa-and-deployment.md))

- El service worker lo genera `vite-plugin-pwa` (`vite.config.ts`). Una versión nueva espera a que se acepte en `UpdateNotice`: la app nunca se recarga sola. No cachees las API de Google ni de Firebase ni descargues teselas por adelantado (política de OpenStreetMap).
- Las cabeceras de seguridad están en `firebase.json` ([ADR 0022](docs/adr/0022-security-headers.md)) y `vite preview` usa las mismas. Un servicio externo nuevo se añade a la `Content-Security-Policy`; si no, el navegador lo bloquea.
- Los iconos se regeneran con `npm run icons` desde los SVG de Wayzi en `public/`: `wayzi-mini.svg` (favicons de 16 y 32 px) y `wayzi-app-icon.svg` (app y PWA). `wayzi.svg` es la mascota completa.
- La marca (paleta Mediterranean Fresh, Fredoka para títulos e Inter para el resto) está en los tokens de `src/app/styles.css`: es el único sitio con valores de color. El texto teal sobre fondo claro usa `--color-primary-text`; `--color-primary` es para fondos con texto blanco. El coral (`--color-accent`) nunca lleva texto encima.
- Los tests de Playwright están en `e2e/` y se ejecutan sobre el build con `npm run test:e2e`.
- La versión estable está en `main` y se publica en Firebase Hosting (`https://wayze-e29f8.web.app`) en cada push si pasan todas las comprobaciones de `ci.yml`, incluidos los e2e y los tests de reglas (`deploy.yml`), o con `npm run deploy`, que no las pasa. **Se trabaja en `develop`** y se fusiona en `main` solo cuando una versión está lista y probada; cada versión publicada lleva su etiqueta (`v2.0.0`). Antes de fusionar, sube el mismo número en `package.json` (`npm version 3.10.0 --no-git-tag-version`): es el que se ve al final de «Mis viajes». Las URLs se construyen siempre con `routes` y respetando `import.meta.env.BASE_URL`.

### Cuentas (v2, ver [docs/adr/0008-sign-in.md](docs/adr/0008-sign-in.md))

- El login va detrás de `AccountSession` y `GoogleAccountPicker` (`src/infrastructure/firebase`). La UI usa `useAccount` (`features/account`) y nunca importa `firebase/*`.
- Sin variables `VITE_FIREBASE_*` no hay pantalla de bienvenida: la app funciona solo en el dispositivo. Los tests montan cuentas con `tests/fakes/fakeAccount.ts` (`renderApp(…, { accountServices })`).
- Con sesión, los viajes van a Firestore con `createCloudTripRepository` (ADR 0009). `AccountTripRepositoryProvider` (`src/app`) elige el repositorio y da a cada cuenta su propia caché de TanStack Query. Las escrituras en Firestore no se esperan (se encolan sin conexión).
- Los tests de pantalla con cuenta usan `tests/fakes/fakeCloud.ts`. El repositorio real y `firestore.rules` se prueban con el emulador en `tests/firestore/` (`npm run test:rules`, necesita Java 21).
- Compartir (ADR 0010) va detrás de `TripSharing` (`createCloudTripSharing`), que las pantallas usan con los hooks de `features/sharing`. A diferencia del resto de cambios, compartir espera al servidor y falla con `offline` sin conexión.
- Quién puede hacer qué lo decide `firestore.rules`; la interfaz solo lo refleja (`canEditTrip`). Las comidas elegidas, las reservas y los cambios del día son del viaje (compartidos); las paradas visitadas (y la hora a la que se marcó cada una, `visitTimes`) son de cada persona. Si cambias las reglas, añade su test en `tests/firestore/` y recuerda desplegarlas (`npx firebase deploy --only firestore`).
- Las entradas en PDF van con su reserva ([ADR 0024](docs/adr/0024-reservation-tickets.md)), detrás de `TripRepository.tickets`: en Firestore, troceadas (Storage es de pago), o en IndexedDB sin cuenta. Los límites de `domain/trip/tickets.ts` y `cloudTicketStore.ts` se repiten en `firestore.rules`: cámbialos a la vez.
- Las horas ajustadas del día no se guardan: las calcula `rescheduleDay` (`domain/replanning`) a partir del plan, las reservas con hora y los `dayChanges` del viaje ([ADR 0016](docs/adr/0016-day-replanning.md)). Un cambio del día se añade o se quita entero (`addDayChange` / `removeDayChange`), nunca reescribiendo la lista.
- `useCurrentTrip` da el viaje ajustado (`trip`, sin las paradas saltadas) y el plan tal cual (`plannedTrip`). Las pantallas muestran `trip`; lo que se mide contra el plan (Reservas, la guía, «Ajustar itinerario») usa `plannedTrip`.
- La parada en la que están quienes viajan, o hacia la que van, la decide `getItineraryFocus` (`domain/trip`), a partir de la hora del destino y de las paradas marcadas ([ADR 0017](docs/adr/0017-itinerary-focus.md)). La card «Siguiente», la barra compacta, la marca «Ahora» y el scroll al abrir el día la usan. Con una marca en el día mandan las marcas, por mucho retraso que haya; marcar una parada es salir de ella, y su hora dice cuándo se llega a la siguiente. No vuelvas a elegir la parada solo por la hora.

### Tests y proceso

- Vitest + Testing Library; tests junto al código (`*.test.ts(x)`), fixtures en `tests/fixtures/`.
- Cobertura mínima del 90 % en `src/domain/` y `src/features/import/` (configurada en `vite.config.ts`).
- Commits pequeños con Conventional Commits: `feat(import): validate itinerary time chaining`.
- Decisiones de arquitectura en `docs/adr/NNNN-titulo.md` (formato ADR corto).
