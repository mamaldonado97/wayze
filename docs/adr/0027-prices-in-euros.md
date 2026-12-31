# 0027 · Precios también en euros

- **Estado:** aceptada
- **Fecha:** 2026-12-31

## Contexto

En un viaje fuera de la zona euro, los precios salían solo en la moneda local y no se podía saber de un vistazo si algo era caro.

## Decisiones

- **El tipo de cambio lo escribe la IA** en `viaje.tipo_cambio_eur`: unidades de la moneda local por 1 EUR, como se suele dar («1 € = 24,85 CZK»). Es opcional y, si no se entiende, cuenta como ausente: un precio orientativo no justifica otra ronda con la IA.
- **La app muestra «≈ X €» junto a los precios** de lugares, restaurantes, reservas y transporte, y bajo el total del presupuesto. En los datos del Día y en las partes del presupuesto no cabe, y va solo la moneda local.
- **Se corrige o se añade en el Resumen.** El valor nuevo sustituye al de la IA en el documento del viaje (`replaceTripSource`), así que lo ven todos los que comparten el viaje. Por eso solo puede cambiarlo su dueño, igual que la guía.
- **Descartado:** una API de tipos de cambio (otro servicio, y no funciona sin conexión), y guardar el cambio en un campo propio de Firestore, que obligaría a cambiar las reglas para algo que casi nunca se toca.
