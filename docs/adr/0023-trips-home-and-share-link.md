# 0023 · «Mis viajes» y el enlace compartido

- **Estado:** aceptada
- **Fecha:** 2026-12-29

## Contexto

En «Mis viajes» lo que más se veía era la cuenta y la papelera roja, no el viaje. Quien abría un enlace compartido sin haber entrado veía la bienvenida general, sin saber por qué, y un enlace caducado parecía una avería.

## Decisiones

- **Un viaje destacado:** el que está en curso, con la próxima parada y cuándo salir; si no hay ninguno, el más próximo. El resto va en «Próximos» y «Anteriores». Lo decide `buildTripsView`, con los mismos cálculos del dominio que usa Día (`getItineraryFocus`, `getStopToHeadTo`, `getDeparture`).
- **Menús para lo que se hace poco:** cerrar sesión y borrar van en un `MenuButton`. Son botones normales en el orden del tabulador, no un `role="menu"`, así que no hace falta una librería ni manejar las flechas.
- **El enlace compartido no pasa por la bienvenida:** `AccountGate` está dentro del router, en `RootLayout`, y deja pasar esa ruta. No se dice adónde es el viaje ni quién lo comparte: las reglas no dejan leerlo hasta entrar.
- **Wayzi para lo que no se encuentra** (`WayziStatus`): enlace caducado, viaje o página que no existe y falta de conexión al unirse. `ErrorState` queda para lo que falla.
- **Ancho del ordenador:** solo en las pantallas marcadas con `data-wide-screen`. Las demás siguen en una columna.

## Consecuencias

- Las tarjetas ya no muestran el país ni el número de paradas. «En tu cuenta» desaparece por ser lo normal, y que los viajes están solo en el dispositivo se dice una vez, bajo las listas.
- Desde un enlace compartido ya no se puede elegir «Continuar sin cuenta»: sin cuenta no se puede abrir.
