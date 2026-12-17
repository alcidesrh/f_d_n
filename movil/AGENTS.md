# AGENTS.md — App móvil del personal

Shell nativo con Capacitor (ADR-060). **No tiene pantallas propias**: su WebView carga el frontend
desplegado y abre en `/chat`. Hoy ese frontend es `frontend/`; las pantallas nuevas de las tres apps viven
en `web/` (`(agencia)`, `(piloto)` y el chat) y llegan al teléfono, sin reinstalar, cuando `web/`
reemplace a `frontend/` en el despliegue. Aquí solo vive lo nativo (permisos, ícono, plugins, la
pantalla de «sin conexión»).

El mismo proyecto arma **tres apps** (ADR-085, ADR-086): la del personal (por defecto) y la de pilotos, con
`FDN_APP=piloto` al sincronizar y `-PfdnApp=piloto` en Gradle (las dos juntas): paquete
`gt.fuentesdelnorte.piloto`, nombre «FDN Pilotos», abre en `/piloto` y agrega `FDN-Piloto/1` al
User-Agent. El backend deja entrar con esa marca solo a pilotos, y a los pilotos solo con ella.

La tercera es la de agencias (ADR-086): `FDN_APP=agencia` y `-PfdnApp=agencia`, paquete
`gt.fuentesdelnorte.agencia`, nombre «FDN Agencias», abre en `/agencia` y agrega `FDN-Agencia/1`. Con esa
marca entran solo usuarios de una agencia; ellos pueden seguir usando también la web.

## Comandos (en `movil/`)

| Comando | Descripción |
|---|---|
| `npm ci` | Dependencias (npm, con `package-lock.json`) |
| `npm run sync` | Copia `www/` y la configuración al proyecto Android. `FDN_APP_URL=https://… npm run sync` apunta a otro servidor (por defecto, producción) |
| `npm run apk` | `sync` + `./gradlew assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk` (requiere JDK 21 y el SDK de Android) |
| `FDN_APP=piloto npm run sync && (cd android && ./gradlew assembleDebug -PfdnApp=piloto)` | El APK de pilotos |
| `FDN_APP=agencia npm run sync && (cd android && ./gradlew assembleDebug -PfdnApp=agencia)` | El APK de agencias |
| `npm run abrir` | Abre el proyecto en Android Studio |
| `python3 recursos/iconos.py` | Regenera ícono y pantalla de arranque desde `frontend/public/pwa/` |

Sin SDK de Android a mano: la acción «App móvil (Android)» de GitHub compila el APK de pruebas en cada
cambio de `movil/` (artefactos `fdn-movil-debug`, `fdn-piloto-debug` y `fdn-agencia-debug`) y a mano con otra URL.

## Qué hay

| Ruta | Qué es |
|---|---|
| `capacitor.config.ts` | Id de la app, servidor (`FDN_APP_URL`), arranque en `/chat`, pantalla de error |
| `www/index.html` | Lo único empaquetado: «Sin conexión» con reintento automático, con el nombre de cada app y la letra de letrero (`www/letrero.woff2`, OFL). Sin dependencias ni plugins |
| `android/` | Proyecto nativo generado por Capacitor, en git. `app/src/main/assets/` es generado por `sync` (fuera de git) |
| `recursos/iconos.py` | Ícono adaptable, redondo y arranque desde los íconos de la PWA |

## Notificaciones (FCM, ADR-061)

Hacen falta dos archivos de un proyecto de Firebase; sin ellos todo compila y funciona, sin notificaciones:

1. En la [consola de Firebase](https://console.firebase.google.com): crear el proyecto y sumarle una app
   Android con el paquete `gt.fuentesdelnorte.dashboard` (la del personal), otra con `gt.fuentesdelnorte.piloto` (la de
   pilotos) y otra con `gt.fuentesdelnorte.agencia` (la de agencias); el `google-services.json`
   descargado después de agregar las tres sirve para todas.
2. **`google-services.json`** (de esa app Android) → `movil/android/app/google-services.json`. Son
   identificadores, no secretos: puede ir en git, o como secreto `GOOGLE_SERVICES_JSON` de GitHub Actions.
3. **Cuenta de servicio** (Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada):
   ese JSON sí es secreto. Va en el servidor, fuera de git, y `PUSH_FCM_CREDENCIAL` (en `.env.local` o
   `.env.prod.local`) lleva su ruta dentro del contenedor del backend. Lo leen `backend` y `worker`.
4. Recompilar el APK. En la app: Mi cuenta → Notificaciones.

El ícono de la barra de estado es `res/drawable/ic_notificacion.xml`; el canal `chat` lo crea la app al
activarlas (`frontend/src/core/chat/pushNativo.ts`; en `web/`, `src/lib/pwa/nativo.ts`).

## Reglas

- Un APK apunta a un solo servidor, siempre por HTTPS. Para probar contra `make dev` en la red local, el
  teléfono tiene que confiar en el certificado de Caddy (o usar `make vps`, que tiene uno público).
- Un plugin nativo se suma aquí (`npm install @capacitor/…` + `npm run sync`) y se usa desde el frontend
  preguntando antes `window.Capacitor?.isNativePlatform()`: el mismo código corre en el navegador. Un APK
  instalado antes de sumar el plugin no lo tiene: el frontend tiene que seguir andando sin él.
- Plugins: `app` (botón atrás), `push-notifications` (FCM) y `haptics` (vibración corta al confirmar una
  venta o un reporte; `web/src/lib/pwa/telefono.svelte.ts`). Las barras del sistema van de borde a borde
  con `SystemBars`, que trae `@capacitor/core`; la conexión se lee de los eventos `online`/`offline` de
  la WebView, sin plugin.
- No hay Web Push ni `window.print()` dentro del WebView (ADR-060, consecuencias). Las notificaciones del
  chat llegan por FCM (ADR-061).
- La firma de publicación (keystore) no va en git.
