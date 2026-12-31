# 0010 · Compartir viajes de la cuenta y retirar Google Sheets

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

En la v1 un viaje se compartía compartiendo su Google Sheet, y la otra persona lo abría con Google Picker. Eso obligaba a cada usuario a dar permisos de Drive y a la app a tener una clave de API de Google. Con los viajes ya en la cuenta (ADR 0009), compartir puede hacerse en Firestore, con el modelo de `members` e `invites` del ADR 0007.

## Decisiones

- **Por correo:** el propietario añade un correo de Google (`trips/{id}/members/{correo}`). El viaje aparece en «Mis viajes» de esa persona cuando entra con esa cuenta. Wayze no envía correos (no hay servidor), así que la pantalla pide avisarle.
- **Con enlace:** el propietario crea un enlace (`invites/{código}`, 16 bytes aleatorios) con un papel: ver, o ver y elegir comidas. Quien lo abre en `/unirse/:código` y ha entrado con Google se añade como miembro con ese papel. Si ya era miembro o es el propietario, solo se abre el viaje. El enlace se copia o se envía con la hoja de compartir del móvil, y se puede desactivar. Quien ya se unió conserva el viaje. Desde el 2026-12-31 solo hay un enlace de cada papel: la pantalla muestra el que ya existe o el botón de crearlo. Los repetidos de antes siguen funcionando y se listan para poder desactivarlos.
- **Reglas:** el propietario puede listar los enlaces que ha creado (`allow list` filtrando por `createdBy`). Es el único cambio en `firestore.rules`.
- **Papeles:** un lector ve las opciones de comida, pero no puede elegir (`canChooseMeals`). Las paradas visitadas son privadas y cualquiera puede marcarlas. Solo el propietario comparte o quita a gente; los miembros ven la lista y pueden dejar el viaje.
- **Borrar un viaje:** el propietario borra en un solo lote el viaje, sus miembros y sus enlaces, porque las reglas comprueban la propiedad contra el viaje. El estado privado de los demás (`userState`) queda huérfano e inaccesible.
- **Espera al servidor:** a diferencia de elegir comida o marcar visitas, compartir no se encola sin conexión. Así solo se dice «compartido» cuando las reglas lo han aceptado.
- **Interfaz:** `TripSharing` (dominio) con `createCloudTripSharing` (Firestore). Solo existe con sesión iniciada, a través de `TripSharingProvider`. Los tests de pantalla usan `tests/fakes/fakeCloudSharing.ts` y el servicio real se prueba con el emulador.
- **Se retira la v1 de Google:** Sheets, Drive, Picker, la conexión con Google, la sincronización y el informe de errores del Sheet. También MSW, que solo probaba esas llamadas. Los viajes de la v1 guardados en un Sheet siguen en el dispositivo como viajes locales, con la última copia descargada, y se pueden subir a la cuenta.

## Consecuencias

- Hay que desplegar las reglas nuevas: `npx firebase deploy --only firestore`.
- `validateSectionTables` (validar las pestañas de un Sheet) se queda en `features/import`, con sus tests, aunque ya no se use al leer viajes. Comparte capas con la importación y podría servir para importar desde una hoja de cálculo.
- Quien abre un enlace sin cuenta tiene que entrar primero. La pantalla de bienvenida conserva la URL, así que al entrar se une directamente.
