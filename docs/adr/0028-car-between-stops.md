# 0028 · Traslados en coche dentro del itinerario

- **Estado:** aceptada
- **Fecha:** 2026-12-31
- **Amplía** la [ADR 0013](0013-travel-by-car.md): el coche ya no sirve solo para llegar y volver.

## Contexto

En un viaje en coche, el prompt decía que el coche se quedaba aparcado «salvo en las excursiones», pero `traslado_modo` no tenía un valor para ir en él. La IA tenía que escribir «taxi/VTC» o un transporte público que nadie iba a coger, con sus minutos y su precio.

## Decisiones

- **`traslado_modo` admite `coche`** (`TransferMode` `car`): el coche de quienes viajan. No es un taxi: se queda donde se aparcó y hay que volver a por él.
- **Al leer se acepta siempre; en el prompt solo se ofrece en los viajes en coche.** El formulario de avión no pregunta por un coche de alquiler, y su prompt no cambia.
- **El prompt en coche** lo reserva para ir a otra población, a un paraje o a un sitio mal comunicado; dentro de una población se sigue a pie o en transporte público. Los minutos incluyen aparcar y el paseo desde el aparcamiento, el coste reparte combustible, peajes y aparcamiento, y el detalle dice dónde aparcar.
- **Que el coche esté donde toca lo pide el prompt, no lo valida la app.** Un descuido ahí no hace imposible el viaje, y el itinerario no dice dónde está cada aparcamiento.
- **Al reajustar el día, un tramo en coche sigue siendo en coche**, aunque el nuevo recorrido sea corto (`rerouteLeg`), y al saltarse una parada basta con que uno de los tramos fuera en coche para que lo sea el que los une (`joinLegs`). Convertirlo en un paseo dejaría el coche atrás.
- **En el mapa**, la ruta de Google Maps que tenga algún tramo en coche se abre en coche y lo dice; las demás siguen a pie. Un enlace de Google Maps solo admite un medio.

## Consecuencias

- Los viajes guardados no cambian: es un valor nuevo de una lista.
- Una ruta en coche también pinta en coche los paseos cortos de esa parte del día. «Cómo llegar», en cada parada, sí usa el medio de su tramo.
- El coche de alquiler en un viaje en avión queda sin cubrir: haría falta preguntarlo en el formulario.
