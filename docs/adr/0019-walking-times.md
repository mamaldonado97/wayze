# 0019 · Tiempos a pie con cuestas y atardecer hacia el oeste

- **Estado:** aceptada
- **Fecha:** 2026-12-14

## Contexto

En el viaje a Lisboa los trayectos a pie se quedaron cortos. El prompt ya pedía «línea recta × 1,35 a 4,5 km/h, y un 25 % más con cuestas», pero la IA no siempre lo cumple: en el plan de prueba de Lisboa da 5 min para unos 540 m y 10 min para unos 920 m, menos incluso que la regla en llano. Además, el atardecer se vio desde el mirador de São Pedro de Alcântara, que mira al este: se ve la luz en las fachadas, no el sol poniéndose.

## Decisiones

- **`viaje.terreno` (`llano` o `cuestas`), opcional.** Lo investiga la IA, porque depende de la ciudad. Si falta, se lee como `llano`: los planes guardados antes siguen igual y no hay que preguntar a la IA. Con `cuestas`, la regla a pie añade `HILLY_WALK_FACTOR` (25 %) a todos los tramos.
- **La app alarga los tramos a pie más cortos que la regla** (`estimateShortWalkMinutes`), cuando la diferencia es de 5 min o más: por debajo puede ser el tamaño del sitio. No se marcan como estimados: los minutos de la IA también lo son, y así el tramo sigue mostrando su distancia y su detalle («A pie · 17 min · 1,2 km»).
- **Solo hasta donde quepa.** Un tramo se alarga lo máximo posible sin llegar más tarde que el plan a una hora fija que no se mueve (una entrada, un evento), sin pasar de la hora máxima de la salida hacia el aeropuerto, sin llegar después de la puesta de sol a un sitio de atardecer al que el plan llegaba a tiempo y sin dejar más paradas fuera de su horario (con el margen de cocina en las comidas): `measureDayTimeMisses`. Las comidas sí se retrasan, como cuando la parada anterior se alarga. Así la corrección de la app nunca bloquea un plan ni crea avisos; en los casos muy justos el tramo puede seguir algo corto.
- **Los viajes guardados** que ya no cuadren con los tramos corregidos se siguen leyendo con los minutos de la IA (`validateSavedPlan`, como con los paseos imposibles).
- **El recálculo del día** (`domain/replanning`: cambiar de restaurante, ver de paso, saltar) sigue usando la regla en llano: la diferencia es pequeña y llevar el terreno hasta allí obligaría a cambiar muchas funciones.
- **Atardecer:** el prompt pide un sitio orientado hacia donde se pone el sol en esas fechas y desde el que se vea ponerse. Si el que mejor encaja en la ruta no lo está, la IA lo dice en las notas de la parada. No hay campo nuevo: la orientación no se puede comprobar sin datos que la app no tiene.
