# 0018 · Resumen más ligero y bono de transporte

- **Estado:** aceptada
- **Fecha:** 2026-12-11

## Contexto

El Resumen pesaba demasiado en el móvil: cada aviso y cada recomendación llevaba su etiqueta de color, y la información práctica dejaba una columna casi vacía. Además, no decía si hace falta una tarjeta o un bono de transporte, ni dónde conseguirlo.

## Decisiones

- **El bono es una opción de `transporte`, no una clave nueva del plan.** El contrato ya tenía los tipos `tarjeta` y `pase turístico`. Se añaden dos campos opcionales, `nombre` y `donde_conseguirlo`. Si faltan, no hay error: se muestra la descripción. Así funciona también en los viajes ya guardados.
- **Solo se muestra si está recomendado**, en «Lo esencial». El prompt pide a la IA no incluir la tarjeta si se puede pagar a bordo o con tarjeta bancaria sin pagar más.
- **El Resumen es un panel de un vistazo**, con cuatro apartados:
  - **Lo esencial:** alojamiento, bono y avisos, en una fila cada uno. Mientras falte la guía, también «Añadir guía»; cuando ya la hay, va al final de la pantalla, porque se genera una vez. De los avisos se ve el primero (la IA los ordena por importancia) y cuántos hay.
  - **Presupuesto:** el total y una barra con en qué se va.
  - **Días:** en horizontal, para que un viaje largo no alargue la pantalla.
  - **Información práctica:** un icono por tema. El transporte y los eventos de cada día son temas más.
- **Lo que hay que leer se abre en un panel inferior** (`BottomSheet`), un tema cada vez. Los temas sin contenido no se muestran.
- **Descartado:** plegar cada lista con «Ver más». Las secciones seguían pesando lo mismo y abrir una empujaba el resto hacia abajo.
