# 0025 · Completar o pedir lo que la IA deja a medias

- **Estado:** aceptada
- **Fecha:** 2026-12-30
- **Amplía** la [ADR 0012](0012-trip-planning-v4.md) y la [ADR 0015](0015-place-suggestions.md).

## Contexto

Con el mismo prompt, ChatGPT gratuito devolvió un plan aprovechable, pero dejó vacías las coordenadas de casi todos los restaurantes porque no pudo contrastarlas. Es lo que se le pide («nunca inventes») y, aun así, la app rechazaba el viaje con 20 errores. En otro intento devolvió dos visitas y ninguna comida, y la app lo habría aceptado.

## Decisiones

- **`lat` y `lng` de lugares y restaurantes son verificables**, no obligatorias. `VerifiedLocation.coordinates` puede ser `undefined`: esa parada no sale en el mapa y sus traslados se toman como los escribió la IA.
- **La app busca por la dirección lo que falta** al pegar una respuesta válida (`missingLocations.ts`), con el mismo `PlaceSearch` que el formulario. Guardar espera a que termine la búsqueda.
- **El alojamiento también se busca** (o el punto de llegada en coche), si se escribió a mano y la IA no lo situó. Si no se encuentra, se dice, y sigue en el centro de los lugares.
- **Ante la duda, sin posición.** Un resultado solo vale si está en la misma calle (o tiene el mismo nombre, si no hay dirección), a menos de 50 km de algún punto conocido del viaje y si con él el plan sigue siendo válido.
- **Las posiciones encontradas siguen en `campos_sin_verificar`**: Photon puede dar el centro de la calle y no el portal.
- **Uso razonable de Photon:** una búsqueda por segundo, 8 s de espera como máximo, y el primer fallo detiene el resto.
- **Nada en silencio** ([ADR 0020](0020-no-silent-data-loss.md)): se dice qué se ha situado y qué no al pegar la respuesta, y el mapa nombra las paradas que no puede mostrar.
- El prompt pide `null` antes que una posición inventada y, en ese caso, la dirección completa.

- **Un plan a medias no se da por bueno:** en una respuesta recién pegada, un día con visitas y ninguna comida es un error (`DAY_WITHOUT_MEALS`) si el viajero está allí toda la franja de la comida o de la cena. La corrección pide también los restaurantes. No se comprueba en los viajes guardados: ninguno debe dejar de abrirse.
- Una `actividad` en el `ALOJAMIENTO` se lee como `alojamiento`, sin preguntar a la IA.

- **Un solape de hasta 10 min no se devuelve a la IA:** la visita empieza ese poco más tarde si no necesita reserva, no es un evento, sigue abierta y llega a tiempo (al atardecer, por ejemplo). Con reserva sigue siendo un error. Alargar los paseos ([ADR 0019](0019-walking-times.md)) no gasta ese margen.
- **Una comida retrasada no salta a otro servicio:** puede acabar en el margen de cierre de la cocina, como ya admitía la validación, y espera 90 min como máximo a que abra. Si no cabe, el error está en la comida y no en la parada siguiente.
- Los errores de horario dicen qué paradas chocan, a qué hora y qué puede hacer la IA.
- **Un nombre raro en `campos_sin_verificar` se ignora.** La lista solo dice qué conviene confirmar: ChatGPT se inventó `horario_cocina_2027` y eso bloqueaba el viaje con 16 errores.
- **Los ratos largos sin planes se dicen, pero no impiden guardar** (`idleGaps.ts`): 3 h o más entre las 10:00 y las 20:00 (4 h si el ritmo es relajado), sin contar traslados ni los días sin actividades del formulario. Un día tranquilo puede ser intencionado, así que no es una incidencia: se ofrece un mensaje para que la IA los complete, y el plan anterior se puede recuperar. El mensaje pide también los avisos, para que no quede uno que diga que el plan está incompleto; lo mismo al corregir un día sin comidas.

## Consecuencias

- Las direcciones de los sitios sin situar se envían a los servidores de komoot.
- Un viaje guardado con sitios sin situar no los vuelve a buscar.
