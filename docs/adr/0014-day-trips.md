# 0014 · Excursiones de un día, sin alojamiento

- **Estado:** aceptada
- **Fecha:** 2026-12-09
- **Amplía** la [ADR 0013](0013-travel-by-car.md): el alojamiento deja de ser obligatorio.

## Contexto

El formulario pedía siempre la dirección del alojamiento, y el mapa, el resumen y el prompt daban por hecho que existía. En una excursión de un día no se duerme en el destino, así que no hay alojamiento. Aun así, la ruta necesita empezar y acabar en algún sitio.

## Decisiones

- **Un viaje es de un día cuando el primer y el último día coinciden** (`isDayTrip`). En ese caso el formulario oculta la dirección del alojamiento y no la pide; si se había escrito antes de cambiar las fechas, se descarta.
- **`aloj_direccion` pasa a ser opcional** en la `solicitud`: `tripRequestSchema` solo la exige en viajes de más de un día. `TripRequest.accommodationAddress` y `TripOverview.accommodationAddress` son `undefined` en una excursión de un día. No hace falta migración.
- **En avión**, el día va del aeropuerto de llegada al de salida: el prompt no pide `aloj_lat`/`aloj_lng`, prohíbe las paradas de tipo `alojamiento` y no se añade el aviso de «alojamiento aproximado».
- **En coche**, el formulario ofrece un «Punto de llegada» opcional (`punto_llegada` en la `solicitud`, `startingPointAddress` en el dominio): dónde se deja el coche o empieza la ruta. Si se da, la ruta empieza y acaba allí. Si no, la IA elige un aparcamiento cerca de la ruta. En los dos casos, las paradas `llegada` y `salida` siguen apuntando a `ALOJAMIENTO` y sus coordenadas van en `aloj_lat`/`aloj_lng`. Se reutiliza el ancla para no añadir un id nuevo al contrato ni otra rama en la validación.
- **La base del viaje** (`getTripBase`: `accommodation`, `startingPoint`, `parking` o `none`) decide en un solo sitio el texto del prompt, el título del punto en el mapa («Alojamiento», «Punto de llegada» o «Aparcamiento»), la tarjeta del resumen y el aviso si la IA no sitúa el punto. `punto_llegada` se ignora si el viaje tiene alojamiento.
- **En la interfaz**, el punto de llegada y el aparcamiento se pintan con un coche. El aparcamiento, que no tiene dirección, se busca en Google Maps por coordenadas (`getAccommodationPlaceQuery`). El resumen solo muestra la tarjeta cuando hay una dirección.

## Consecuencias

- Una excursión de un día no puede tener alojamiento aunque se quiera dar uno (por ejemplo, si se duerme la noche anterior): se trata como un día sin base.
- El nombre `ALOJAMIENTO` del ancla no describe bien el aparcamiento; si se añade un tercer tipo de base, convendrá un ancla propia.
