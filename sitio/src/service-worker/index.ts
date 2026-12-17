/**
 * Trabajador de la página instalada como app (PWA). Hace poco a propósito:
 *
 * - Los archivos de la compilación (`/_app/immutable/…`, llevan su huella en el
 *   nombre) se guardan al usarse y después salen del teléfono: abre más rápido.
 * - Sin red, una página (navegación) muestra `sin-conexion/index.html`: vender y ver
 *   asientos necesita la API en vivo, así que no se guardan páginas ni datos.
 * - La API, el pago (3-D Secure), Mercure y el mapa no pasan por aquí.
 */
import { version } from '$app/env'
import { assets } from '$app/manifest'
import { asset } from '$app/paths'
import { self as sw } from '$app/service-worker'
import { BASE as base } from '#lib/base.ts'

/** Lo de `static/` (íconos, manifiesto y la pantalla sin conexión): pocos KB. */
const estaticos = assets.map((a) => asset(a.path))

const ARCHIVOS = `pagina-archivos-${version}`
const COMPILACION = 'pagina-compilacion'
const SIN_CONEXION = `${base}/sin-conexion/index.html`
const INMUTABLES = `${base}/_app/immutable/`

sw.addEventListener('install', (e) => {
  e.waitUntil(caches.open(ARCHIVOS).then((c) => c.addAll(estaticos)).then(() => sw.skipWaiting()))
})

sw.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const nombre of await caches.keys()) {
        // La compilación anterior deja de servir con la nueva: se vacía entera.
        if (nombre !== ARCHIVOS) await caches.delete(nombre)
      }
      await sw.clients.claim()
    })(),
  )
})

sw.addEventListener('fetch', (e) => {
  const pedido = e.request
  if (pedido.method !== 'GET') return
  const url = new URL(pedido.url)
  if (url.origin !== sw.location.origin || !url.pathname.startsWith(`${base}/`)) return

  if (pedido.mode === 'navigate') {
    e.respondWith(fetch(pedido).catch(async () => (await caches.match(SIN_CONEXION)) ?? Response.error()))
    return
  }

  if (url.pathname.startsWith(INMUTABLES)) {
    e.respondWith(
      (async () => {
        const guardado = await caches.match(pedido)
        if (guardado) return guardado
        const respuesta = await fetch(pedido)
        if (respuesta.ok) {
          const copia = respuesta.clone()
          e.waitUntil(caches.open(COMPILACION).then((c) => c.put(pedido, copia)))
        }
        return respuesta
      })(),
    )
  }
})
