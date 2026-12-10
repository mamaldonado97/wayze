# 0017 · Dónde están quienes viajan: la parada actual y la siguiente

- **Estado:** aceptada
- **Fecha:** 2026-12-10

## Contexto

La card «Siguiente» de la pantalla del día elegía la parada solo por la hora (`getNextStop`) e ignoraba las visitas marcadas. Con retraso, saltaba a la parada de después aunque siguieras en la actual, y «Cómo llegar» llevaba al sitio equivocado. Si ibas adelantado, podía mostrar una parada ya visitada. Además, la pantalla abría siempre arriba, con lo ya hecho por delante, y la card desaparecía al hacer scroll.

## Decisiones

- **Una sola regla, `getItineraryFocus`** (`domain/trip`), da la parada en la que están quienes viajan o hacia la que van, y si ha empezado. La usan la card, la barra, la lista y el scroll, para que la pantalla nunca se contradiga.
  - Sin marcas, manda el reloj del destino: la primera parada que no ha terminado.
  - Con marcas, la primera parada después de la última marcada. Se saltan las que no se pueden marcar (el alojamiento) una vez pasada su hora.
  - Las marcas ganan si dicen que se va adelantado, o con retraso de una parada como mucho. Si van más atrás, lo probable es que se olvidara marcar una, y gana el reloj. Las marcas de días posteriores al del reloj no cuentan: un toque por error en otro día no hace saltar el foco.
  - Diferencia con `getDelayContext` (ADR 0016), que confía siempre en las marcas del día. Allí se pregunta por un retraso; aquí se orienta sin preguntar, y una marca olvidada no debe dejar la pantalla atascada.
- **La card enseña adónde ir, no dónde se está.** Mientras se está en una parada, la card ya muestra la siguiente, con «Cómo llegar»; la parada en curso la marca la lista con «Ahora». En la última parada del viaje, la card la muestra a ella («Ahora · hora»). La card no tiene un botón «Terminé»: haría lo mismo que el check de la parada en la lista y ocuparía sitio del itinerario.
- **«Sal a las 12:00 · 15 min de trayecto»** se calcula con la hora de la parada menos su tramo de llegada. Pasada esa hora, dice «Sal ya». Solo hoy y si hay tramo.
- **En la lista**, la parada en curso lleva «Ahora». La siguiente, si aún no ha empezado, lleva antes una línea coral. Las dos llevan `aria-current="step"`.
- **Las paradas anteriores se pliegan** («Ver N paradas anteriores») hoy y desde dos paradas. El número se fija al abrir el día: una parada recién marcada no desaparece bajo el dedo.
- **Al abrir hoy**, la pantalla salta sin animación a la parada en curso si no se ve. No lo hace al volver atrás (`ScrollRestoration` deja la pantalla donde estaba) ni en otros días.
- **Barra compacta** sobre la navegación inferior, cuando la card sale de la vista y tiene «Cómo llegar». Al tocar su texto, la lista baja hasta esa parada. No se muestra junto al aviso de «Deshacer» ni con la hoja de «Voy tarde», que ocupan el mismo sitio. No hay botón de volver arriba.
