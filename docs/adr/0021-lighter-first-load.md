# 0021 · Primera carga más ligera

- **Estado:** aceptada
- **Fecha:** 2026-12-29

## Contexto

Toda la app, salvo el mapa y la lista de aeropuertos, iba en un solo archivo de 1,55 MB (469 kB comprimido). Un tercio era Firestore, que solo hace falta con la sesión iniciada.

## Decisiones

- **Firestore aparte:** `AccountServices.loadTripStore` descarga el almacén de viajes de la cuenta cuando hay sesión. La sesión (Firebase Auth) sigue en el archivo principal, porque decide la primera pantalla. Mientras se descarga se ve «Cargando…»; si falla, un error con «Reintentar», nunca los viajes del dispositivo.
- **Pantallas ocasionales aparte:** planificador, guía, compartir, unirse a un viaje, «Ajustar itinerario» y la vista previa de una reserva se cargan con `React.lazy` desde el `index.ts` de su módulo. Día, Mapa, Reservas, Resumen, lugar y comida siguen en el principal: son las que se usan durante el viaje. Se probó la opción `lazy` de las rutas de React Router, pero en los tests esas pantallas acababan en la pantalla de error.
- **`sideEffects` en `package.json`:** sin él, los `index.ts` que reexportan arrastran todo al archivo principal. Un archivo nuevo que haga algo solo con importarse tiene que añadirse a esa lista.
- **Fuentes:** solo los alfabetos latinos. Los nombres en griego o cirílico usan la fuente del dispositivo.

## Consecuencias

- El archivo principal pesa 913 kB (280 kB comprimido). Con una red móvil lenta simulada, la bienvenida aparece en 3,0 s en lugar de 4,2 s. Con la sesión iniciada, la primera visita tarda lo mismo.
- El service worker sigue guardando todos los archivos, así que todo funciona sin conexión después de la primera visita.
