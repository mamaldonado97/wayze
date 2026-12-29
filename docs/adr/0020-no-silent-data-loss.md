# 0020 · Nada se pierde en silencio

- **Estado:** aceptada
- **Fecha:** 2026-12-29

## Contexto

Las escrituras en Firestore no se esperan (ADR 0009). Eso permite trabajar sin conexión, pero dejaba varios casos en los que se perdían datos, o un cambio, sin que la app dijera nada.

## Decisiones

- **Cerrar sesión:** antes de borrar la copia local se espera hasta 4 segundos a que se envíe lo pendiente (`hasUnsentChanges`). Si no se consigue, la app pregunta antes de seguir.
- **Subir un viaje del dispositivo:** `TripRepository.uploadTrip` espera al servidor (20 segundos como máximo) y solo entonces se borra la copia del dispositivo. El viaje conserva su identificador, así que reintentar no crea un duplicado, y lo que el servidor ya tiene no se sobrescribe.
- **Cambios rechazados:** si la cuenta o el dispositivo no guardan un cambio ya pintado, un aviso lo dice y se queda hasta que se lee. Las mutaciones que lo necesitan llevan `meta: REPORTS_SAVE_FAILURE`.
- **Viajes que ya no validan:** `listTrips` los devuelve aparte (`unreadableTrips`). «Mis viajes» los muestra, permite copiar sus datos y borrarlos.
- **Quitar a una persona:** si hay enlaces activos, se ofrece desactivarlos también, porque con uno podría volver a entrar. Los enlaces se desactivan antes de quitarla.
- **Pantallas que fallan:** `ScreenError` sustituye al error de React Router. Dentro de un viaje se conserva la navegación.

## Consecuencias

- Los viajes v3 que quedaran en un dispositivo vuelven a verse en la lista, como viajes que no se pueden abrir.
- Los enlaces siguen sin caducar, y cambiar el correo de una persona no ofrece desactivarlos.
- `ScreenError` cubre las pantallas, no un fallo en los proveedores que envuelven al router.
