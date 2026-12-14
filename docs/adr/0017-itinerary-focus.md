# 0017 · Dónde están quienes viajan: la parada actual y la siguiente

- **Estado:** aceptada
- **Fecha:** 2026-12-10

## Contexto

La card «Siguiente» de la pantalla del día elegía la parada solo por la hora (`getNextStop`) e ignoraba las visitas marcadas. Con retraso, saltaba a la parada de después aunque siguieras en la actual, y «Cómo llegar» llevaba al sitio equivocado. Si ibas adelantado, podía mostrar una parada ya visitada. Además, la pantalla abría siempre arriba, con lo ya hecho por delante, y la card desaparecía al hacer scroll.

## Decisiones

- **Una sola regla, `getItineraryFocus`** (`domain/trip`), da la parada en la que están quienes viajan o hacia la que van, y si ha empezado. La usan la card, la barra, la lista y el scroll, para que la pantalla nunca se contradiga.
  - Sin marcas, manda el reloj del destino: la primera parada que no ha terminado.
  - Con marcas, la primera parada después de la última marcada. Se saltan las que no se pueden marcar (el alojamiento) una vez pasada su hora.
  - Con una marca en el día del reloj, mandan las marcas por mucho retraso que haya: ir tarde sin decírselo a la app es normal (se recorta sobre la marcha), y una marca olvidada se arregla con un toque. Un día nuevo vuelve a empezar por el reloj: lo que quedó sin marcar ayer no retiene el foco. Las marcas de días posteriores al del reloj no cuentan: un toque por error en otro día no hace saltar el foco.
  - Así coincide con `getDelayContext` (ADR 0016), que también confía en las marcas del día.
  - _Revisado el 2026-12-14, tras el viaje a Lisboa._ Antes, con más de una parada de retraso ganaba el reloj, por si se había olvidado una marca. En la práctica, quien iba tarde sin pulsar «Voy tarde» veía cómo su parada se plegaba y la card pasaba a la siguiente, y tenía que desplegar y marcar a mano.
- **Marcar una parada es salir de ella.** Cada marca guarda su hora (`visitTimes`, privada como las marcas). Con ella, quienes viajan llegan a la parada siguiente tras el trayecto: hasta entonces van de camino (`isUnderWay` es `false`, aunque su hora ya haya pasado) y, al llegar tarde, aún les queda toda la visita. Sin hora (marcas de antes), se supone que la parada empezó a su hora, como antes. `getDelayContext` usa la misma hora para el «según la hora» de «Voy tarde».
- **La card avisa del retraso en lugar de cambiar de parada:** «Vais 2 h 30 min por detrás del plan» cuando, terminando la parada en curso y saliendo después, se llega 15 min tarde o más a la siguiente (en pasos de 5 min; lo calcula `getItineraryFocus` como `minutesLate`). Es información, no una alarma: «Voy tarde» está justo debajo. _2026-12-14:_ sin la hora de la marca, el aviso bajaba al marcar una parada tarde (daba por hecha la visita siguiente).
- **La card enseña adónde ir, no dónde se está.** Mientras se está en una parada, la card ya muestra la siguiente, con «Cómo llegar»; la parada en curso la marca la lista con «Ahora». En la última parada del viaje, la card la muestra a ella («Ahora · hora»). La card no tiene un botón «Terminé»: haría lo mismo que el check de la parada en la lista y ocuparía sitio del itinerario.
- **«Sal a las 12:00 · 15 min de trayecto»** se calcula con la hora de la parada menos su tramo de llegada. Pasada esa hora, dice «Sal ya». Solo hoy y si hay tramo.
- **En la lista**, la parada en curso lleva «Ahora». La siguiente, si aún no ha empezado, lleva antes una línea coral, pero solo si no se va con retraso (el mismo umbral que «Vais … por detrás del plan»): con retraso, la línea parecería decir que se va por delante del horario, y la parada se destaca solo con el borde. Las dos llevan `aria-current="step"`.
- **Las paradas anteriores se pliegan** («Ver N paradas anteriores») hoy y desde dos paradas. El número se fija al abrir el día: una parada recién marcada no desaparece bajo el dedo.
- **Al abrir hoy**, la pantalla salta sin animación a la parada en curso si no se ve. No lo hace al volver atrás (`ScrollRestoration` deja la pantalla donde estaba) ni en otros días.
- **Barra compacta** sobre la navegación inferior, cuando la card sale de la vista y tiene «Cómo llegar». Al tocar su texto, la lista baja hasta esa parada. No se muestra junto al aviso de «Deshacer» ni con la hoja de «Voy tarde», que ocupan el mismo sitio. No hay botón de volver arriba.
