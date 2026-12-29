# Crear el proyecto de Firebase (v2)

Esto lo hace **solo el propietario de la app, una vez**. Quien use la app después solo pulsa "Entrar con Google". Lleva unos 10 minutos.

> La consola de Firebase cambia los nombres de los menús de vez en cuando. Si alguno no coincide, busca el más parecido.

## 1. Crear el proyecto

1. Entra en <https://console.firebase.google.com/> con tu cuenta de Google.
2. **Crear un proyecto** (o **Añadir proyecto**). Nombre: `Wayze`.
3. Google Analytics: desactívalo; la app no lo usa.
4. Cuando termine, pulsa **Continuar**.

Usa un proyecto **nuevo**, no el de Google Cloud de la v1: aquel tiene la pantalla de consentimiento en modo prueba y la v1 publicada lo sigue usando.

## 2. Activar el inicio de sesión con Google

1. Menú **Compilación → Authentication → Comenzar**.
2. Pestaña **Método de inicio de sesión** → **Google** → **Habilitar**.
3. **Nombre público del proyecto:** `Wayze`. Es lo que verán los usuarios al entrar.
4. **Correo electrónico de asistencia:** tu correo. Pulsa **Guardar**.

Firebase crea y publica solo la pantalla de consentimiento de Google, con permisos básicos (nombre, correo y foto). No hay que añadir usuarios de prueba ni pedir verificación.

## 3. Crear la base de datos

1. Menú **Compilación → Firestore Database → Crear base de datos**.
2. **Edición:** Standard.
3. **Ubicación:** `europe-southwest1 (Madrid)` o `eur3 (Europa)`. **No se puede cambiar después.**
4. **Reglas:** empieza en **modo de producción**, que lo deniega todo. Las reglas de verdad se suben desde el repositorio en el paso 6.

## 4. Registrar la app web y copiar su configuración

1. **Configuración del proyecto** (rueda dentada) → **General** → **Tus apps** → icono web `</>`.
2. **Apodo:** `Wayze web`. Marca **"Configurar también Firebase Hosting"**.
3. Firebase muestra un bloque `const firebaseConfig = { … }`. Copia estos valores a `.env.local`:

```bash
VITE_FIREBASE_API_KEY=AIza...            # apiKey
VITE_FIREBASE_AUTH_DOMAIN=tu-proyecto.firebaseapp.com   # authDomain
VITE_FIREBASE_PROJECT_ID=tu-proyecto     # projectId
VITE_FIREBASE_APP_ID=1:123:web:abc       # appId
```

Estos valores **no son secretos**: identifican el proyecto y acaban dentro de la app publicada. La seguridad está en las reglas de Firestore y en los dominios autorizados.

## 5. Usar las cuentas de Google del móvil

Para que en Android aparezcan directamente las cuentas de Google del dispositivo (sin abrir una página de Google), la app necesita el ID del cliente web que Firebase creó para el login:

1. **Authentication → Método de inicio de sesión → Google** → despliega **Configuración del SDK web** → copia el **ID de cliente web**. Termina en `.apps.googleusercontent.com`.
2. Añádelo a `.env.local`:

```bash
VITE_FIREBASE_GOOGLE_CLIENT_ID=123-abc.apps.googleusercontent.com
```

3. Ese cliente tiene que permitir los orígenes desde los que se abre la app. En <https://console.cloud.google.com/>, con el proyecto de Firebase seleccionado: **APIs y servicios → Credenciales → Web client (auto created by Google Service)** → **Orígenes de JavaScript autorizados**. Añade:
   - `http://localhost` y `http://localhost:5173` (desarrollo).
   - `http://localhost:4173` (`npm run preview`).
   - `https://tu-proyecto.web.app` y `https://tu-proyecto.firebaseapp.com` (publicada).

Sin este paso la app funciona igual, pero "Entrar con Google" abre la página de Google en lugar del selector de cuentas del móvil.

4. En ese mismo cliente, en **URIs de redirección autorizados**, añade `https://tu-proyecto.web.app/__/auth/handler`. Publicada en Firebase Hosting, la app inicia sesión a través de su propio dominio (`resolveAuthDomain`), y Google solo vuelve a las direcciones de esta lista. Sin ella, el login falla con `redirect_uri_mismatch`. Es lo que hace funcionar el login en la app instalada en un iPhone (ADR 0008).

## 6. Dominios autorizados

En **Authentication → Configuración → Dominios autorizados** ya aparecen `localhost`, `tu-proyecto.firebaseapp.com` y `tu-proyecto.web.app`, que es donde se publicará la app. No hace falta tocar nada salvo que uses un dominio propio.

## 7. Pásame el ID del proyecto

Con el **ID del proyecto** (`projectId`) dejo el repositorio apuntando a él (`.firebaserc`) y te preparo la subida de las reglas de seguridad. Para subirlas desde tu ordenador:

```bash
npx firebase login
npx firebase deploy --only firestore --project tu-proyecto
```

## 8. Publicar la app (Firebase Hosting)

La app se publica en `https://tu-proyecto.web.app`. Hay dos formas:

- **Desde tu ordenador**, con la sesión de `npx firebase login` y los valores de `.env.local`:

  ```bash
  npm run deploy   # build + Hosting + reglas de Firestore
  ```

- **Automática:** cada push a `main` la publica (`.github/workflows/deploy.yml`) si antes pasan todas las comprobaciones de `ci.yml`: formato, lint, tipos, tests con cobertura, e2e y reglas de Firestore. Necesita, una vez, dos cosas en GitHub (**Settings → Secrets and variables → Actions**):
  1. **Variables** (pestaña _Variables_): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` y `VITE_FIREBASE_GOOGLE_CLIENT_ID`, con los mismos valores que `.env.local`. Son públicos: acaban en la app.
  2. **Secreto** (pestaña _Secrets_) `FIREBASE_SERVICE_ACCOUNT`: en la consola de Firebase, **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**, y pega el contenido entero del JSON que se descarga. Ese archivo **sí es secreto**: no lo guardes en el repositorio y bórralo de tu ordenador después de pegarlo.

Sin ellos, el workflow falla con un mensaje que dice cuál falta, y la app publicada no cambia.

## Comprobar las reglas en local

```bash
npm run test:rules
```

Arranca el emulador de Firestore y prueba las reglas con usuarios simulados. Necesita **Java 21 o superior**.
