# 0016 · Reservas con hora y replanificación del día

- **Estado:** en curso (fases 1 y 2 de 4: dominio y persistencia)
- **Fecha:** 2026-12-10

## Contexto

El itinerario planifica una parada a una hora, pero la reserva real es a otra, y durante el viaje hay retrasos. El resto del día no se adaptaba. Las horas nuevas se calculan, no se guardan: se obtienen del plan importado y de las decisiones de quienes viajan, así que todos los dispositivos ven lo mismo y funciona sin conexión.

## Decisiones

- **`domain/replanning`**, con funciones puras:
  - `rescheduleDay` recoloca el día.
  - `listRecoverableStops`, `evaluateRecoveryChoice` y `suggestRecoveryChoice` sirven para recuperar tiempo.
  - `getDelayContext` dice dónde está quien viaja y cuánto retraso marca el reloj.
  - `buildDayScheduleInput` lo prepara todo a partir del `Trip`.
- **Horas fijas y hora límite.** Las reservas con hora y la llegada tienen hora fija. La salida tiene hora límite: puede empezar más tarde de lo planificado, pero no después del vuelo menos la antelación del aeropuerto. Si el plan ya empieza más tarde, se toma como está.
- **Llegar tarde a una hora fija retrasa lo que sigue.** La reserva conserva su hora, pero el resto del día se calcula desde la llegada real. «Voy tarde» y el aviso del día nombran también las demás horas fijas que se pierden («Tampoco llegáis a…»).
- **Salir tarde hacia la primera parada.** Si tiene reserva con hora, «Voy tarde» dice que no se llega y cuánto se llega tarde. No hay paradas antes que puedan ceder, así que no ofrece ajustar nada por ella.
- **Una reserva con hora siempre fija su parada.** No hay «solo guardar la hora». Fija la primera parada en ese lugar, la misma por la que `listReservations` fecha la reserva. Una reserva sin hora no fija nada, pero la parada no se ofrece para saltar.
- **Las paradas flexibles nunca se adelantan** a su hora planificada. Nada se acorta en silencio: lo que no cabe es un déficit que decide quien viaja.
- **Ajustes como lista por día**: retraso, modo de parada (`passingBy`, `skipped` o `normal` para volver a añadirla) y duración de comida (mínimo 45 min). El aviso que sale al ajustar ofrece «Deshacer» ese cambio; después, «Volver al plan original» los quita todos. No hay «Deshacer el último cambio»: en la tarjeta no queda claro cuál es el último. Así funcionan en cualquier dispositivo. La reserva no es un ajuste.
- **Saltar una parada** une sus tramos en uno estimado (≈). Los minutos de los tramos se reparten según la distancia directa: una parada que pilla de camino ahorra solo la visita, y un rodeo ahorra también el viaje. Sin coordenadas se suman todos los tramos. Antes se tomaba el tramo mayor, que se quedaba corto justo con las paradas de camino.
- **Otro restaurante:** los tramos de una comida son los del restaurante principal del plan. Al elegir otro se estiman (≈) con `rerouteLeg`: a pie, los minutos del plan más lo que cambia el paseo; en transporte, en proporción a la distancia, sin acortarse nunca, y solo pasan a ser a pie si el tramo nuevo es de 20 min o menos y el del plan no lo era. Lo que sigue se recoloca, y puede dejar de llegar a una hora fija.
- **«De paso»** solo vale si los dos tramos contiguos son a pie y el rodeo es de 5 min o menos (línea recta × 1,35 a 4,5 km/h).
- **Qué se puede ajustar:** solo las visitas sin reserva del tramo, después de la parada en curso. Las comidas se acortan. Una ya acortada no se vuelve a ofrecer.
- **Último recurso:** si saltando todas las visitas y acortando todas las comidas no se llega, «Ajustar itinerario» ofrece saltar una comida o renunciar a una reserva, incluida la que se pierde. Nunca se sugiere, y se puede volver a añadir. Renunciar a una reserva con hora es un ajuste propio (`giveUpBooking`) que guarda esa hora: si se reserva a otra, la parada vuelve sola, y la reserva no se toca. Una comida sin ningún restaurante abierto también se puede quitar desde el aviso. Sin nada elegido no hay nada que guardar: el botón es «Volver al día».
- **Sugerencia:** antes ver de paso que saltar, y antes gratis que exterior y que de pago. Los imprescindibles nunca se sugieren. A igual pérdida, la parada que menos visita quita. Con «la que más ahorra», el plan habría sugerido saltar la parada más larga del día.
- **La parada en curso** la da el reloj del destino. Si quien viaja ya ha marcado visitas ese día, es la primera sin marcar que el reloj ha pasado. El reloj solo estima un retraso si, saliendo ya, no se llega a tiempo a la siguiente parada.
- **Atardecer y eventos:** una visita cuyo `mejor_momento` es el atardecer avisa si se llega después de ponerse el sol. Una visita planificada para un evento avisa si se llega después de que empiece; el evento se reconoce porque su hora está escrita en los eventos del día o en el título o las notas de la parada, entre la hora planificada y 15 min después (`findStopMoment`). Solo es un aviso, no un déficit: el día cabe igualmente. Solo se calcula, así que vale también para los viajes ya guardados.
- **Avisos de horario:** solo de lo que la replanificación ha movido, también las reservas a otra hora que la planificada (en Reservas se avisa al escribirla, y no impide guardarla). El plan importado ya se aceptó.
- **Comidas y cierre del restaurante:** una comida puede acabar hasta 15 min después del cierre, igual que al importar (`MEAL_CLOSING_MARGIN_MINUTES`). si un cambio lleva una comida más allá del cierre de su restaurante, al juzgar el retraso esa comida pasa a tener una hora límite (`withMealClosingLimits`), como la salida. Así «Voy tarde» y el aviso del día llevan a «Ajustar itinerario», donde también se puede acortar esa comida o elegir otro restaurante. Solo se limita la comida que no cabe: un límite parte el día en tramos y no debe esconder paradas a la recuperación. Las visitas que quedan cerradas se avisan y se pueden quitar.
- **Imprescindibles:** los marca la IA con `imprescindible` en `lugares` (fase 4). Nunca se sugieren para saltar; si quien viaja los salta igualmente, «Ajustar itinerario» se lo recuerda.
- **Persistencia (fase 2):**
  - `StoredTrip.dayChanges` guarda los cambios de cada día. Un `DayChange` reúne los ajustes de un toque (un retraso, o las paradas elegidas para recuperar tiempo), con `changeId`, `createdAt` y `createdBy`, y se deshace entero.
  - El repositorio ofrece `addDayChange`, `removeDayChange` y `clearDayChanges`.
  - En Firestore se guardan en `dayChanges.<fecha>`, una lista por día. Añadir usa `arrayUnion`; deshacer usa `arrayRemove` del cambio tal como está guardado. Así no se pisa lo que otra persona añade a la vez, y funciona sin conexión desde la copia local.
  - `createdBy` lo pone el repositorio con el correo de la cuenta.
  - Los editores y el propietario pueden escribirlos; los lectores no (`firestore.rules`).
  - Al subir un viaje del dispositivo a la cuenta, sus cambios van con él.
- **Lectura tolerante** (`readStoredDayChanges`, en `schema/`, que usan los dos repositorios): un cambio que no se entiende, por ejemplo uno escrito por una versión más nueva, se descarta sin dejar el viaje ilegible.
- **El orden** de los cambios es el de llegada al servidor, no el del reloj de cada móvil.
- **Interfaz (fase 3):**
  - Las pantallas ven el viaje ajustado: `TripLayout` calcula `adjustTripItinerary` y `useCurrentTrip` da `trip` (ajustado, sin las paradas saltadas) y `plannedTrip` (el plan tal cual). Lo que se mide contra el plan (Reservas, la guía, «Ajustar itinerario») usa `plannedTrip`.
  - Un tramo estimado lleva `Transfer.isEstimated` y se muestra «≈ 15 min», sin distancia.
  - «Voy tarde» está en la tarjeta «Siguiente», solo el día de hoy del viaje y para quien puede editarlo. La hoja propone 10, 15, 30 y 45 min, y la estimación del reloj en «Otro» («según la hora»). Si todo cabe, «Ajustar el día» lo guarda y un aviso ofrece «Deshacer»; si no, «Elegir qué ajustar» abre «Ajustar itinerario» (`dia/:fecha/ajustar?desde&retraso`), que no guarda nada hasta «Ajustar el día», salvo que se salga desde ella a elegir otro restaurante o a cambiar una reserva: entonces guarda el retraso y lo elegido, porque el retraso es real igualmente. Al guardar desaparece del historial, para que volver atrás no sume el retraso otra vez.
  - El retraso y lo elegido para recuperarlo se guardan como un solo cambio, y se deshacen juntos.
  - «Cambios en este día», al final del día, lista las reservas que mueven el día y los ajustes, con «Volver a añadir» para una parada saltada y «Volver al plan original».
  - Si el día tal como queda no llega a una hora fija (por ejemplo, porque una reserva ha movido una visita), el día lo avisa encima de las paradas («No llegáis a la salida al aeropuerto: faltan 5 min») con «Ajustar itinerario», que se abre sin retraso. Si es hoy, solo mira a partir de la parada en curso.
  - Las vistas reciben las decisiones de quien viaja junto al `currentTrip` entero: nunca se esparcen (`...decisions`) en la entrada de `buildDayScheduleInput`, porque su `trip` es el ajustado y pisaría el plan.
  - En Reservas, una hora distinta de la planificada avisa de cuánto se mueve. Si con ella el día no llega a una hora fija (`findBookingTimeDeficit`), lo dice y el botón del formulario pasa a ser «Ajustar itinerario»: guarda la reserva y abre esa pantalla sin retraso. Si cabe, enlaza a «Así quedaría el día» (`reservas/:id/vista-previa?hora&nota`), que compara con el día sin la hora de esa reserva y no guarda nada hasta «Guardar reserva».
  - Al volver de «Así quedaría el día» sin guardar, la tarjeta está como se dejó, con la hora y la nota escritas: el borrador va en el estado de la entrada de Reservas en el historial (`bookingDraft.ts`), así que también vale el gesto de volver del móvil. Si la reserva ha cambiado desde entonces, el borrador se descarta.
  - El aviso de una visita que quedará cerrada ofrece «Quitar del itinerario» si no tiene reserva, en el día y en «Así quedaría el día» (donde se guarda junto con la reserva). Es un ajuste `skipped` más, con su «Volver a añadir».
  - Una reserva hecha dice para cuándo está reservada: «Cuándo» lleva la hora de la reserva (o la planificada si no tiene hora) y desaparece el consejo de la IA, que era una tarea pendiente y podía hablar de otra hora. La etiqueta queda en «Reservado»; solo lleva la hora si la reserva no tiene día.
  - «Recuperar tiempo» se llama «Ajustar itinerario» (`dia/:fecha/ajustar`).
- **Prompt (fase 4):** dos campos opcionales en `lugares`, sin cambiar la versión del formato (un plan anterior sigue valiendo):
  - `imprescindible` (`true` solo en los pocos que no deben perderse) pasa a `Place.isMustSee`.
  - `franja_reserva_min`, los minutos entre franjas de entrada, pasa a `Place.entrySlotMinutes` (0 equivale a no tener franjas). Las franjas de menos de una hora empiezan en cada hora en punto (xx:00, xx:45); las de una hora o más, a medianoche. Al reservar, el formulario sugiere la franja más cercana a la hora planificada (`findNearestEntrySlot`; si hay dos igual de cerca, la más tarde, porque nadie entra antes de llegar) con «Usar las 14:00».
  - El validador no avisa de nada nuevo: los dos campos son opcionales y no hay nada que comprobar.

## Consecuencias

- Hay que desplegar las reglas nuevas: `npx firebase deploy --only firestore`.
- `stopId` sigue siendo `día-orden`, como en las comidas elegidas: si una corrección reordena las paradas, los ajustes de ese día pueden quedar en otra parada.
