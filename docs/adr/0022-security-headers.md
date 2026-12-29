# 0022 · Cabeceras de seguridad

- **Estado:** aceptada
- **Fecha:** 2026-12-29

## Contexto

Firebase Hosting servía la app sin política de contenido ni otras cabeceras de seguridad. La app guarda la sesión de Google y los viajes en el navegador: si algún día se colara un script ajeno, nada le impediría leerlos y enviarlos fuera.

## Decisiones

- **`firebase.json`** envía `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy` con todo menos con las rutas `/__/`, que son de Firebase (el inicio de sesión). Las rutas se eligen con una expresión regular sin búsqueda negativa, que Hosting (RE2) no admite. El emulador de Hosting no aplica bien estas reglas en Windows, porque cambia las barras de las rutas.
- **Orígenes permitidos:** la propia app, Google (inicio de sesión y Firestore), las teselas de OpenStreetMap, las direcciones de Photon y las fotos de perfil de Google.
- **`style-src 'unsafe-inline'`:** lo necesita el botón de Google, que inserta estilos. Los scripts insertados en la página siguen bloqueados.
- **`font-src data:`:** Vite incrusta en el CSS las fuentes más pequeñas.
- **`Referrer-Policy: strict-origin-when-cross-origin`:** OpenStreetMap exige saber qué web pide las teselas, así que no se puede ocultar del todo.
- **Las mismas cabeceras en `vite preview`:** `vite.config.ts` las lee de `firebase.json`. `e2e/securityHeaders.spec.ts` recorre la app y falla si algo queda bloqueado.

## Consecuencias

- Un servicio externo nuevo tiene que añadirse a la política; si no, el navegador lo bloquea.
- Los e2e no entran con una cuenta de Google: si se cambia la política o el inicio de sesión, hay que probarlo a mano después de publicar.
- Las dependencias que llegan a la app quedan sin avisos de `npm audit`. Los que siguen son de herramientas de desarrollo (sobre todo `firebase-tools`), y corregirlos exige cambios de versión incompatibles.
