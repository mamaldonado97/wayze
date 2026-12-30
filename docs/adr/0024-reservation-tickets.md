# 0024 · Entradas en PDF en las reservas

- **Estado:** aceptada
- **Fecha:** 2026-12-30

## Contexto

Las entradas compradas acababan en el correo, en WhatsApp o en Drive, y había que buscarlas en la puerta. Tienen que estar en su reserva, en el móvil de todos los que viajan y sin depender de la conexión.

## Decisiones

- **Dónde se guardan:** donde está el viaje. Con cuenta, en Firestore; sin ella, en IndexedDB. `TripRepository.tickets` (`TicketStore`) esconde la diferencia.
- **Firestore y no Firebase Storage:** Storage exige el plan de pago (Blaze). Un documento admite 1 MiB, así que el PDF se reparte en trozos de 900 000 bytes (`trips/{id}/tickets/{id}/chunks/{n}`), escritos en un solo lote con la ficha de la entrada: nunca se ve una entrada a medias.
- **Límites:** solo PDF (se mira el contenido, no el nombre) y 5 MB por archivo. `firestore.rules` limita también el tamaño.
- **Permisos:** como las reservas. Las ve todo el que ve el viaje, también con un enlace, y la pantalla lo dice; las añaden y borran el propietario y los editores.
- **Sin conexión:** al abrir un viaje de la cuenta se descargan todas sus entradas (`useTicketsReadyOffline`). La copia local de Firestore pasa de 40 a 200 MB para que no las descarte.
- **Abrir:** en una pestaña nueva, con el visor del dispositivo. En la app instalada en un iPhone, abrir archivos así ha fallado en varias versiones de iOS; por eso hay también un botón de compartir (guardar en Archivos, imprimir), que se usa solo si el navegador rechaza la pestaña. Un visor propio (pdf.js) sería una dependencia nueva y pesada: solo si esto no basta.
- **Desmarcar una reserva** no borra sus entradas: siguen a la vista en la tarjeta pendiente.
- **Subir un viaje del dispositivo** a la cuenta sube también sus entradas antes de borrar la copia local (ADR 0020).

## Consecuencias

- Hay que desplegar las reglas nuevas; `deploy.yml` lo hace al publicar.
- El plan gratuito de Firestore incluye 1 GiB en total: a 5 MB por entrada, como mínimo unas 200.
- Si el propietario borra un viaje sin conexión, las entradas que ese dispositivo no conociera quedan en la base de datos, donde nadie puede leerlas.
