# 0009 · Viajes en la cuenta (Firestore)

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

Con la sesión iniciada, los viajes tienen que estar en la cuenta: verse en cualquier dispositivo, abrirse sin conexión y no mezclarse nunca con los de otra cuenta que use el mismo móvil. Los viajes guardados antes en el dispositivo no se pueden perder.

## Decisiones

- **Repositorio:** `createCloudTripRepository` (`infrastructure/firebase`) implementa el mismo `TripRepository` que el de IndexedDB, con el modelo de datos del ADR 0007. Las pantallas no cambian: siguen usando los hooks de `features/trips`.
- **Sin conexión:** Firestore guarda su propia copia en IndexedDB (`persistentLocalCache` con varias pestañas). Las lecturas usan esa copia si no hay red y las escrituras se encolan. Por eso las escrituras no se esperan: con la red caída la promesa no terminaría hasta volver a tenerla. Los fallos (por ejemplo, un lector que intenta elegir comida) llegan a `onWriteError`.
- **Cambios en vivo:** el repositorio ofrece `subscribeToTrip` (`onSnapshot`) y `TripLayout` lo usa con `useTripLiveUpdates`: lo que cambie otro dispositivo o un miembro del viaje aparece solo.
- **Qué repositorio se usa:** lo decide `AccountTripRepositoryProvider` (`src/app`): con sesión, el de la cuenta; sin ella, el del dispositivo. Cada cuenta (y el modo sin cuenta) tiene su propia caché de TanStack Query y el árbol se vuelve a montar al cambiar de cuenta, así que nunca se ven, ni un instante, los viajes de otra.
- **Al cerrar sesión** se termina Firestore y se borra su copia local (`clearIndexedDbPersistence`). Los viajes siguen en la cuenta.
- **Guardar:** con sesión, todo viaje nuevo va a la cuenta, sea cual sea el destino que pida la pantalla de importación.
- **Borrar:** el propietario borra el viaje para todos; un miembro solo lo deja (borra su entrada en `members`).
- **Viajes del dispositivo:** con sesión y viajes solo en el dispositivo, "Mis viajes" ofrece "Subir a mi cuenta". Se copian el texto importado, las comidas elegidas y las paradas visitadas, y después se borran del dispositivo. `StoredTrip` lleva ahora `sourceText` para poder copiarlo.
- **Tests:** `tests/firestore/cloudTripRepository.test.ts` prueba el repositorio real contra el emulador y `firestore.rules` (`npm run test:rules`). Las pantallas se prueban con `tests/fakes/fakeCloud.ts`, un Firestore en memoria con las mismas reglas de acceso.

## Consecuencias

- Firestore añade bastante al bundle principal (unos 1,4 MB sin comprimir en total). Cargarlo en diferido queda pendiente.
- Si se cierra sesión con cambios todavía sin enviar (sin conexión), esos cambios se pierden. Desde el [ADR 0020](0020-no-silent-data-loss.md), la app avisa antes.
- Compartir viajes de la cuenta está en el ADR 0010.
