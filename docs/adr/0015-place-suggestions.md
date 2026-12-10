# 0015 · Sugerencias de aeropuertos y direcciones en el formulario

- **Estado:** aceptada
- **Fecha:** 2026-12-09
- **Amplía** la [ADR 0014](0014-day-trips.md): el alojamiento y el punto de llegada pueden llegar ya situados.

## Contexto

Los aeropuertos y las direcciones se escribían a mano. Así había erratas, nombres que la IA tenía que interpretar y alojamientos que la IA no conseguía situar, que acababan en el aviso de «ubicación aproximada».

## Decisiones

- **Aeropuertos: una lista incluida en la app**, sin servicios externos. `npm run airports` (`scripts/generate-airports.mjs`) genera `src/infrastructure/places/airports.json` a partir de OurAirports (dominio público). Incluye los aeropuertos con vuelos regulares y código IATA, unos 4.000. Se busca por código, por ciudad (también en español, con una lista corta de nombres propios como «Praga» o «Atenas») y por nombre, sin tener en cuenta mayúsculas ni acentos (`searchAirports`). La lista va en un archivo aparte del build (unos 140 KB comprimida): se carga al escribir en el campo y queda en la caché del service worker, así que funciona sin conexión. El formulario guarda `Nombre (IATA)`.
- **Direcciones: Photon** (`photon.komoot.io`), el buscador de OpenStreetMap pensado para sugerir mientras se escribe. Nominatim lo prohíbe en su política de uso, y Google Places necesitaría facturación y una clave. Photon no pide cuenta, pero su servidor público es de uso razonable: solo se le pregunta al escribir en el campo, tras una pausa de 400 ms y con al menos 3 letras, y no se cachea en el service worker. Las sugerencias muestran la atribución a OpenStreetMap.
- **Siempre se acepta el texto escrito.** Si no hay conexión, Photon falla o no hay coincidencias, el campo lo dice y sigue funcionando como antes.
- **Las coordenadas de la sugerencia elegida viajan con el formulario** (`aloj_lat`/`aloj_lng` en la `solicitud`, `TripRequest.baseCoordinates`). Corresponden a la base del viaje: el alojamiento o, en una excursión de un día en coche, el punto de llegada. Si se edita el texto a mano, se descartan (`applyTripFormChanges`). Con ellas, el prompt da las coordenadas a la IA y no le pide `aloj_lat`/`aloj_lng`, y `deriveTrip` las prefiere a las de la IA.
- **Todo va detrás de `PlaceSearch`** (`domain/places`), montado en `appDependencies` (`createPlaceSearch`) y simulado en los tests (`tests/fakes/fakePlaceSearch.ts`, que `renderApp` usa por defecto). El campo es un `Combobox` accesible (patrón combobox de WAI-ARIA) en `shared/ui`.
- **No se añaden dependencias:** Photon se consulta con `fetch` y la lista se genera con Node.

## Consecuencias

- Lo que se escribe en el campo de dirección se envía a los servidores de komoot.
- Si el servidor público de Photon deja de estar disponible o limita las peticiones, basta con otra implementación de `PlaceSearch` (otra instancia de Photon o un servicio con clave).
- Las coordenadas de los aeropuertos siguen viniendo de la IA. La lista ya las tiene, así que se podrían tomar de ella si algún día hace falta.
