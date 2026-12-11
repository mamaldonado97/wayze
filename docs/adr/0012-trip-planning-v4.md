# 0012 · Formato v4: prompt generado por la app, JSON y datos calculados

- **Estado:** aceptada
- **Fecha:** 2026-12-01
- **Sustituye** en parte la decisión de entrada de datos de la sección 2 de `INICIO-PROYECTO.md` (pegar la salida de un prompt v3 escrito a mano).

## Contexto

El prompt v3 (`docs/prompt-viaje-v3.md`) tiene 155 líneas que el usuario edita a mano, y su salida casi siempre necesita varias rondas de corrección. Medido sobre la fixture de Lisboa (un viaje de solo dos días con actividades):

- La salida ocupa unos 55 KB. La guía es el 53 % y el itinerario solo el 8 %. Un viaje de una semana obliga a varios «continúa».
- De los 57 códigos de incidencia, unos 14 vienen del CSV y de los marcadores, y unos 12 de campos que la app podría calcular (`hora_fin`, `dia_semana`, `google_maps_url`, `dia`, `orden`, la antelación del aeropuerto…). Solo unos 15 son errores reales del plan: cerrado ese día, horas que no encadenan, referencias rotas…

Hay una restricción: **sin coste para la app**. Cada usuario usa la IA que prefiera, con su propia cuenta, pegando un prompt.

## Opciones valoradas

| Opción                                                                      | Decisión                                                                                                       |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Que la app llame a la API de una IA (Cloud Functions o Firebase AI Logic)   | Descartada por ahora: requiere el plan Blaze y tiene coste por viaje. El contrato v4 sirve igual si se retoma. |
| Conector MCP para Claude o ChatGPT                                          | Descartada: requiere alojar un servidor con OAuth y depende de cada plataforma y plan.                         |
| Datos de lugares desde Google Places                                        | Descartada: sus condiciones no permiten guardar los datos, y eso choca con el modo sin conexión.               |
| Seguir con CSV y solo acortar el prompt                                     | Descartada: siguen los errores de comillas y de número de campos.                                              |
| **JSON, prompt generado desde un formulario y datos calculados por la app** | **Elegida.**                                                                                                   |

## Decisiones

### Qué escribe la IA y qué calcula la app

- **Lo da el formulario, no la IA:** destino, fechas, viajeros, equipaje, vuelos (fecha y hora, aeropuerto y aerolínea), dirección del alojamiento, ritmo y preferencias.
- **Lo calcula la app al leer el viaje, no la IA:**
  - toda la tabla `meta`;
  - de `viaje`, los campos que repiten el formulario y `antelacion_aeropuerto_min` (regla del equipaje);
  - de `dias`, `dia_semana`, `amanecer` y `atardecer` (algoritmo solar de la NOAA con las coordenadas del alojamiento y la zona horaria, sin dependencias nuevas);
  - de `lugares` y `restaurantes`, `google_maps_url` y `fecha_verificacion` (fecha en que se generó el prompt);
  - del itinerario, `dia`, `fecha` y `orden` (salen del anidamiento), `hora_fin`, la `hora_inicio` de las paradas sin hora fija y `traslado_distancia_m` (línea recta × 1,35, la regla del prompt v3);
  - de la guía, `orden` y `titulo` (salen de la posición).
- **Lo escribe la IA:** solo lo que requiere investigar o decidir: lugares, restaurantes, horarios, precios, el orden de las paradas, duraciones, traslados, festivos, eventos, transporte, información práctica y avisos.

### Horas del itinerario

Cada parada lleva su duración y el traslado a la siguiente. `hora_inicio` es opcional, salvo en la primera parada de cada día: se escribe solo cuando la hora importa (apertura, evento, atardecer o reserva). La app encadena las demás. Si una hora fija es anterior a la que permite el encadenado, es un error real (`TIME_CHAINING_VIOLATION`). Si es posterior, queda tiempo libre. La parada de llegada toma la hora del vuelo si no trae hora.

Así desaparecen por diseño `END_TIME_MISMATCH`, `STOP_ORDER_SEQUENCE_INVALID`, `DAY_NUMBER_DATE_MISMATCH`, `WEEKDAY_MISMATCH`, `GOOGLE_MAPS_URL_MISMATCH` y `AIRPORT_BUFFER_RULE_MISMATCH`. Hay dos más que también dejan de existir en v4:

- `LAST_STOP_TRANSFER_NOT_NONE`: la app pone «ninguno» en el traslado de la última parada del viaje.
- `ITINERARY_DATE_OUTSIDE_TRIP`: los días y las paradas son la misma lista, así que una fecha fuera del viaje ya da `DAYS_TABLE_DATES_MISMATCH`.

Las reglas compartidas descartan en v4 las incidencias de los códigos que solo existen en v3.

### Formato

- La respuesta de la IA es un objeto JSON con `"formato": "wayze-plan-v4"` y las claves `viaje`, `dias` (cada día con sus `paradas`), `lugares`, `restaurantes`, `transporte`, `info_practica` y `avisos`. Las claves siguen en español, como en v3, y se traducen al dominio solo en `src/schema/v4/`.
- Los nombres de campo son los de v3 siempre que se puede, para reutilizar los mensajes y las reglas.
- Los horarios son un objeto por fecha (`{"2026-12-12": "10:00-18:00", "2026-12-13": "cerrado"}`) en lugar de una cadena con `"; "`.
- Las listas son arrays. Los booleanos, números y coordenadas son valores JSON.
- Los aeropuertos llevan coordenadas, para calcular la distancia de esos traslados (y, más adelante, para mostrarlos en el mapa: pendiente del ADR 0011).
- **Lectura tolerante:**
  - se extrae el JSON aunque venga dentro de un bloque de código o con texto alrededor;
  - en los valores de enumeración se ignoran mayúsculas y acentos;
  - los booleanos admiten `true` / `false` y `"si"` / `"no"`;
  - los números admiten texto con coma decimal;
  - las horas admiten `9:30`.

  Son errores que se arreglan sin preguntar a nadie.

- La precisión de las coordenadas solo se avisa con menos de 4 decimales (unos 11 m): en JSON, `38.7100` llega como `38.71` y no se puede saber cuántos decimales tenía.

### Documento guardado

`sourceText` sigue siendo un texto que se valida al leerlo (ADR 0007). En v4 es un JSON con:

```json
{ "formato": "wayze-v4", "solicitud": { … }, "plan": { … }, "guia": { … } }
```

- `solicitud`: los datos del formulario y la fecha de creación.
- `plan`: la respuesta de la IA.
- `guia`: opcional.

Los datos calculados no se guardan: se vuelven a calcular al leer, así que un arreglo en el cálculo llega también a los viajes ya guardados.

`parseStoredTrip` lee el documento v4 (al principio también leía v3; ver «Cambios tras probarlo»).

### Validación

- Las capas 4 (referencias) y 5 (reglas) se reutilizan tal cual: trabajan sobre el `Trip` del dominio.
- En v4 las capas son estructura (JSON), tipos, referencias y reglas. La capa CSV no existe.
- Las incidencias de v4 llevan además una **ruta** (`dias[2].paradas[3].traslado.min`). Las reglas, que trabajan con filas del `Trip`, se traducen a esa ruta con el mapa que se construye al calcular el viaje. La ruta es lo que se muestra al usuario y lo que va en el mensaje para la IA.
- Cada código indica en qué formatos puede aparecer. Las fixtures inválidas de v4 están tipadas sobre los códigos de v4, así que un código nuevo sin su fixture no compila (como en el ADR 0002).
- **Corrección:** la IA devuelve un JSON con `"formato": "wayze-correccion-v4"` y solo las claves afectadas, completas. La app sustituye esas claves en el borrador. Tiene un valor de `formato` propio para que un plan completo al que le falta una clave dé `MISSING_SECTION` y no se tome por una corrección. Sin `formato`, una respuesta con solo algunas claves obligatorias se trata como corrección.
- Los campos vacíos se pueden escribir como `null` u omitirse.

### Guía opcional

La guía sale del prompt principal. Una vez guardado el viaje, quien puede editarlo (el propietario o el viaje en el dispositivo) puede pedir **«Añadir guía»**. La app genera un segundo prompt con los lugares del itinerario y su contexto (día, hora y siguiente parada). La respuesta es `{"formato": "wayze-guia-v4", "guia": [{"lugar_id": "L01", "apartados": ["…", "…", "…", "…", "…"]}]}` y se guarda en el mismo documento. Sin guía, el detalle del lugar no muestra la tarjeta de guía.

### Prompt

- Lo genera la app (`features/planner`) a partir del formulario. Tiene tres partes: las variables, las reglas fijas y el formato, que se escribe a partir de las mismas definiciones de `src/schema/v4/`, así que no se puede desalinear.
- El texto del prompt está en español dentro de `features/planner/model/prompt/` y no en `es.ts`. Es el contrato con la IA, no un texto de la interfaz, igual que antes lo era `docs/prompt-viaje-v3.md`. Un test de instantánea fija su contenido.

### Interfaz (fase B)

- **Pantalla «Nuevo viaje»** (`/nuevo-viaje`), con tres pasos:
  1. **Formulario.** Se valida en `validateTripForm`. Como máximo 14 días por viaje: más no cabe en una respuesta de la IA.
  2. **Prompt.** Se copia de un toque, y se puede ver antes de copiarlo.
  3. **Respuesta.** Validación en vivo, mensaje de corrección y guardar.
- **Borrador.** Todo se guarda en el dispositivo como un borrador aparte: el formulario, la solicitud fijada al preparar el prompt (con su fecha) y la última respuesta completa.
- **Inicio.** «Planificar un viaje nuevo» lleva al planificador. El importador v3 sigue en `/importar`, enlazado como «Importar un texto del formato anterior», hasta la fase D.
- **Ubicación de los errores.** En v4, cada incidencia muestra su ruta («Dónde: lugares[0].categoria») en lugar de sección, fila y columna.

### Cambios tras probarlo (2026-12-01)

- **v3 retirado del todo.** Por ahora la app la usa una sola persona, así que se borran el importador v3 (`/importar`), su parser CSV, su prompt (`docs/prompt-viaje-v3.md`), sus fixtures y las reglas que solo comprobaban campos que v4 calcula. Los viajes v3 ya guardados dejan de abrirse: hay que planificarlos de nuevo. Se va también la dependencia `papaparse`, que solo usaba el parser CSV, y los tipos de Node se declaran de forma explícita en `tsconfig.app.json` (antes llegaban a través de `@types/papaparse`).
- **Sin aerolínea en el formulario.** El prompt pide la terminal habitual para el vuelo y un aviso si no se puede deducir.
- **Fechas de los vuelos por defecto:** la llegada sigue al primer día y la vuelta al último, mientras estén vacías o sigan igual (`applyTripFormChanges`).
- **Pasos más directos:**
  - **Paso 2:** instrucciones, «Copiar prompt», y abajo «Introducir la respuesta» y «Cancelar», que vuelve al formulario. El prompt solo se muestra si falla el copiado.
  - **Paso 3:** la respuesta y su validación; «Generar corrección» solo si hay errores; abajo «Guardar viaje» y «Cancelar», que vuelve al prompt.
  - «Cancelar» nunca borra nada: el borrador se conserva hasta guardar el viaje.

### Primera prueba con una respuesta real (2026-12-01)

Un viaje real a Lisboa necesitó tres rondas de corrección. Ninguna se debía a un fallo de la IA:

- Cerró horarios con `24:00`, que no era una hora válida.
- Dio una sola opción para una merienda, que el prompt no pedía triplicar.

Se cambian dos cosas:

- **Lectura.** `24:00` se acepta como cierre a medianoche. Una comida sin `opciones_ids` ofrece su restaurante principal. Un campo verificable vacío y no anotado se marca como sin verificar por su cuenta.
- **Gravedad.** Solo es error lo que deja el viaje ilegible o mal planificado:
  - JSON y tipos;
  - referencias e ids repetidos;
  - fechas;
  - horario de apertura;
  - encadenado de horas y aeropuerto.

  Los detalles de forma pasan a ser avisos, que no se muestran (el panel solo enseña una nota para revisar el viaje):
  - número de opciones de una comida;
  - huecos en los ids;
  - un plan B al aire libre;
  - fechas que faltan en un horario;
  - nombres desconocidos en `campos_sin_verificar`.

Cada error obliga a otra ronda con la IA, así que solo debe serlo lo que de verdad hay que corregir.

### Pruebas con otras IAs: Budapest y Praga (2026-12-02)

La mayoría de los errores eran de horarios que no hacían el plan imposible. Hay más formas de responder que la app tiene que entender. Se cambia lo siguiente:

- **Horarios:**
  - No se comprueban en los lugares recomendados como «exterior».
  - En una comida solo tiene que estar abierto el restaurante planificado. Las alternativas cerradas son un aviso (`MEAL_OPTION_CLOSED`).
  - Una comida puede terminar hasta 15 min después del cierre (`MEAL_CLOSING_MARGIN_MINUTES`).
- **Esperar a la apertura:** una parada sin hora fija que llegaría antes de que abra su lugar (o el restaurante planificado) espera a la apertura (`scheduleDayStops`), como haría el viajero.
- **Respuestas cortadas:** se reconocen (`JSON_TRUNCATED`) y se pide «continúa», no la respuesta entera. Si la respuesta trae bloques de código, se une solo lo que hay dentro de ellos, así que se pueden pegar seguidas todas las partes.
- **Datos que faltan:**
  - `null` en una fecha de un horario es un horario desconocido ese día.
  - Sin coordenadas del alojamiento (por una dirección vaga), se usa el centro de los lugares y se añade un aviso. El formulario pide calle, número y ciudad.
- **Prompt:**
  - comidas y cenas con hora;
  - el horario es el de lo que se visita (mercadillo, plaza o fachada), no el del interior.

### Pruebas: Marrakech y Vigo (2026-12-02)

- **Datos imposibles.** Un paseo que nadie haría en ese tiempo (un kilómetro en un minuto) lo corrige la app con su estimación y lo marca con «≈». Un traslado imposible por la distancia (un sitio situado en otra ciudad) es un error, `IMPOSSIBLE_TRANSFER`: la app no puede saber cuál de los dos sitios está mal. Los límites son muy holgados (12 km/h a pie, 150 en transporte y 350 en tren, en línea recta). Los viajes ya guardados se abren igualmente.
- **La hora de llegada es la del formulario**, aunque la IA escriba otra en la parada de llegada. Un viaje ya guardado cuyo plan no cabe con la del formulario conserva la de la IA (`validateSavedPlan`), para que se pueda seguir abriendo.
- **Hora de las comidas orientativa.** La hora de una comida es un deseo, no una reserva: si la parada anterior termina más tarde, la comida se retrasa (`isFixedTimeFlexible`) en lugar de dar `TIME_CHAINING_VIOLATION`. Las horas de visitas, llegada y salida siguen siendo fijas.
- **Plan vacío.** Un plan sin ninguna visita es el error `EMPTY_ITINERARY`, el único que se muestra en ese caso, y la corrección pide la respuesta completa. Una IA sin búsqueda web devolvió un plan vacío que, tras corregir detalles de forma, se llegó a importar.
- **Datos opcionales:** un día sin `paradas` y unos aeropuertos sin coordenadas. Sin coordenadas, la distancia de esos traslados es 0.

### Guía opcional (fase C, 2026-12-02)

- **Entradas:**
  - una tarjeta «Guía de los lugares» en el Resumen, con «Añadir guía» o «Volver a generar»;
  - un aviso con enlace en el detalle de un lugar sin guía.

  Solo las ve quien puede cambiar el contenido del viaje (`canReplaceTripContent`): el propietario, o cualquiera si el viaje está solo en el dispositivo.

- **Pantalla `/viaje/:id/guia`,** con dos pasos, como el planificador (`CopyPromptStep` y `AnswerCheckPanel` son compartidos):
  - el prompt (`buildGuidePrompt`), con los lugares visitados, una vez cada uno, cuándo se visitan y qué va después;
  - la respuesta.
- **Respuesta:** se pide para todos los lugares. Se valida contra el viaje guardado (`validateGuideText`): el viaje entero se vuelve a validar con la guía dentro. La corrección pide la guía completa, o que continúe si se cortó. Se acepta también la lista sin envoltorio.
- **Guardar:** `TripRepository.replaceTripSource` sustituye el documento del viaje y mantiene comidas elegidas, reservas y visitas. En Firestore solo lo permite al propietario, como ya decían las reglas.
- **Borrador:** la respuesta pegada se guarda por viaje (`saveGuideDraft`), porque en el iPhone la app puede recargarse al volver de la app de la IA.

### Precisión del prompt (2026-12-11)

- La IA escribe lugares y restaurantes antes que los días, para que las horas salgan de los horarios y no al revés. El orden de las claves al leer sigue dando igual.
- Cada día con alojamiento empieza con una parada `alojamiento` de 0 min: así la app conoce el primer trayecto y dice cuándo salir. Un viaje sin ella sigue valiendo.
- El prompt da un método para los minutos a pie (el mismo de `walkingDistance.ts`) y para las duraciones, y pide simular el reloj de cada día antes de responder.
- Las coordenadas se piden con 5 decimales (cerca de 1 m): 6 aparentaban una precisión que la IA no tiene.
- El contrato no cambia: ni campos ni versión del formato.

## Fases

- **A. Contrato y validador v4, sin interfaz:** `src/schema/v4/`, cálculo de los campos derivados en `domain/`, lectura tolerante, validación con rutas, lector doble v3/v4 en `parseTrip`, fixture válida de Lisboa en v4 y una inválida por cada código de v4.
- **B. Formulario, prompt y pantalla:** el formulario (guardado en el borrador), el generador del prompt, pegar y validar la respuesta, la corrección por claves y guardar.
- **C. Guía opcional:** hecha (ver «Guía opcional»).
- **D. Cierre:** hecha. Documentación, Playwright del planificador y de la guía, y versión `v3.0.0`. Retirar v3 se adelantó (ver «Cambios tras probarlo»).

## Consecuencias

- **Tamaño medido** con Lisboa:
  - el plan v4 ocupa unos 34 KB en JSON compacto (30 KB omitiendo los vacíos), frente a 54 KB de la salida v3 completa;
  - la guía, que ahora es opcional, ocupa otros 27 KB;
  - el JSON pesa más que el CSV equivalente (las claves suponen unos 12 KB). Es el precio de no tener errores de comillas ni de número de columnas, y se compensa de sobra al sacar la guía.

- El prompt deja de ser un documento que se edita a mano. Su fuente de verdad pasa a ser `src/schema/v4/` más el generador. `docs/prompt-viaje-v3.md` queda como referencia del formato antiguo.
- Hay que mantener dos lectores (v3 y v4) mientras existan viajes v3 guardados.
- La distancia de los traslados es una estimación en línea recta: ya no suma el 30 % de las cuestas que pedía el prompt v3.
- Llegar en tren o en coche sigue fuera de alcance: el formulario, como el v3, asume vuelos.
