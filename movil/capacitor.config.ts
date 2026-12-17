import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Shell nativo del personal (ADR-060): un WebView que carga la app web desplegada,
 * no una copia empaquetada. Así el teléfono corre siempre la misma versión que el
 * backend y un despliegue no obliga a reinstalar la app.
 *
 * `FDN_APP_URL` elige el servidor al sincronizar (`npm run sync`): el dominio de
 * producción por defecto; en desarrollo, p. ej. `https://192.168.1.20` (el Caddy
 * de `make dev` en la red local).
 */
const url = (process.env.FDN_APP_URL ?? 'https://fdn2.duckdns.org').replace(/\/$/, '')

/**
 * `FDN_APP=piloto` arma la app de pilotos (ADR-085): otro paquete, otro nombre,
 * abre en `/piloto` y agrega a su User-Agent la marca `FDN-Piloto/1`. Con esa marca
 * el backend deja entrar solo a pilotos, y a los pilotos solo con ella
 * (`App\Piloto\ReglasAccesoPiloto`). El paquete nativo lo elige Gradle con
 * `-PfdnApp=piloto` (`android/app/build.gradle`): las dos opciones van juntas.
 */
const piloto = process.env.FDN_APP === 'piloto'

/**
 * `FDN_APP=agencia` arma la app de agencias (ADR-086): paquete
 * `gt.fuentesdelnorte.agencia`, abre en `/agencia` y agrega `FDN-Agencia/1`. Con
 * esa marca el backend deja entrar solo a usuarios de una agencia
 * (`App\Agencia\ReglasAccesoAgencia`); ellos pueden seguir usando la web. En
 * Gradle va con `-PfdnApp=agencia`.
 */
const agencia = process.env.FDN_APP === 'agencia'

const config: CapacitorConfig = {
  appId: piloto ? 'gt.fuentesdelnorte.piloto' : agencia ? 'gt.fuentesdelnorte.agencia' : 'gt.fuentesdelnorte.dashboard',
  appName: piloto ? 'FDN Pilotos' : agencia ? 'FDN Agencias' : 'Fuentes del Norte',
  ...(piloto ? { appendUserAgent: 'FDN-Piloto/1' } : agencia ? { appendUserAgent: 'FDN-Agencia/1' } : {}),
  // Solo lo que va dentro del APK: la pantalla de «sin conexión».
  webDir: 'www',
  server: {
    url,
    // Como la PWA: la app del personal abre en el chat; la de pilotos y la de agencias, en su inicio.
    appStartPath: piloto ? '/piloto' : agencia ? '/agencia' : '/chat',
    // El servidor no respondió: pantalla local con «Reintentar».
    errorPath: 'index.html',
    allowNavigation: [new URL(url).host],
  },
  // El fondo de la WebView mientras carga la primera pantalla: el gris del andén de
  // `web/src/app.css`, así no hay un destello blanco entre el arranque y la app.
  backgroundColor: '#f1f4f5',
  android: {
    // Solo HTTPS, también en desarrollo (Caddy ya lo sirve así).
    allowMixedContent: false,
  },
  plugins: {
    // De borde a borde: la página se dibuja bajo las barras del sistema (ya usa
    // `viewport-fit=cover` y `env(safe-area-inset-*)`), y el frontend elige el
    // color de sus íconos con la apariencia (`web/src/lib/pwa/telefono.svelte.ts`).
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
}

export default config
