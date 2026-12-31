# 0026 · Antelación en el aeropuerto

- **Estado:** aceptada
- **Fecha:** 2026-12-31

## Contexto

La app pedía estar en el aeropuerto 90 minutos antes con equipaje de mano y 120 con maleta facturada. Es poco cuando hay control de pasaportes, con colas más largas desde el sistema europeo de entradas y salidas, y perder un vuelo es el error más caro que puede causar un itinerario.

## Decisiones

- **120 minutos siempre y 180 con control de pasaportes**, sin distinguir el equipaje.
- **El control se deduce del aeropuerto de salida elegido en las sugerencias:** lo hay si su país no está en el espacio Schengen (`isSchengenCountry`). Se da por hecho que se vuelve a un país Schengen. Si no es así, o si el aeropuerto se escribió a mano, se marca o desmarca en el formulario, que dice con cuánta antelación contará el plan.
- **Los viajes ya guardados conservan la regla antigua.** Un viaje se valida cada vez que se lee: con la regla nueva, uno planificado para llegar 90 minutos antes dejaría de abrirse. La solicitud guarda `control_pasaportes`; si falta, se aplica 90/120.
- **Descartado:** que lo diga la IA. La regla forma parte del prompt, así que hay que saberla antes de preguntar.

La lista de países está en `src/domain/places/schengenArea.ts`. Chipre prevé entrar en 2027: habrá que añadirlo.
