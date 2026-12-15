/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * El service worker de la app (lo registra `lib/pwa/app.svelte.ts`):
 *
 * - Guarda el código de esta versión para arrancar rápido y sin red. Las
 *   respuestas de la API no se guardan: una taquilla la usan varios usuarios
 *   y esta caché no distingue entre ellos.
 * - La versión nueva espera a que la acepten («Actualizar»): recargar sola
 *   cortaría una venta.
 * - Muestra los avisos del chat con la app cerrada (Web Push). La carga la arma
 *   el backend (`App\Chat\Push\AvisosPush::contenido`): { titulo, cuerpo, url, etiqueta }.
 */
import { version } from '$app/env'
import { assets, immutable } from '$app/manifest'

const sw = self as unknown as ServiceWorkerGlobalScope
const CACHE = `fdn-${version}`
/** Las rutas llegan relativas a la base (sin «/» inicial). */
const absoluta = (p: string) => (p.startsWith('/') ? p : `/${p}`)
const build = immutable.map((f) => absoluta(f.path))
const files = assets.map((f) => absoluta(f.path))

// La shell se pide a "/": Caddy manda `/index*` al backend (la documentación de la API).
const PRECACHE = ['/', ...build.filter((f) => /\.(js|css|woff2)$/.test(f)), ...files.filter((f) => /^\/(favicon\.svg|manifest\.webmanifest|pwa\/icono-192\.png)$/.test(f))]
const CODIGO = new Set(build)
// Lo que sirve el backend y no la app.
const DEL_BACKEND = /^\/(api|graphql|pagina|mapas|docs|bundles|contexts|_profiler|_wdt|\.well-known|auth|logout|index)/

sw.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)))
})

sw.addEventListener('activate', (e) => {
  // Borra las versiones anteriores, también las del frontend anterior (Workbox).
  e.waitUntil(
    (async () => {
      for (const clave of await caches.keys()) if (clave !== CACHE) await caches.delete(clave)
      await sw.clients.claim()
    })(),
  )
})

sw.addEventListener('message', (e) => {
  if ((e.data as { tipo?: string } | null)?.tipo === 'saltar') void sw.skipWaiting()
})

sw.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== sw.location.origin || DEL_BACKEND.test(url.pathname)) return

  // El código lleva su versión en el nombre: de la caché, y si no está, de la red y se guarda.
  if (CODIGO.has(url.pathname)) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        const guardada = await cache.match(url.pathname)
        if (guardada) return guardada
        const res = await fetch(req)
        if (res.ok) void cache.put(url.pathname, res.clone())
        return res
      })(),
    )
    return
  }

  // Las páginas, de la red; sin red, la shell de esta versión.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(async () => (await caches.match('/')) ?? Response.error()))
  }
})

/** La app está a la vista: el chat ya avisa dentro, la notificación sobra. */
async function appALaVista(): Promise<boolean> {
  const ventanas = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return ventanas.some((c) => c.visibilityState === 'visible' && c.focused)
}

sw.addEventListener('push', (e) => {
  let datos: { titulo?: string; cuerpo?: string; url?: string; etiqueta?: string } = {}
  try {
    datos = e.data ? e.data.json() : {}
  } catch {
    return
  }
  e.waitUntil(
    appALaVista().then((visible) => {
      if (visible) return
      return sw.registration.showNotification(datos.titulo || 'Mensaje nuevo', {
        body: datos.cuerpo || '',
        tag: datos.etiqueta,
        // @ts-expect-error `renotify` existe en Chrome y Android aunque falte en los tipos.
        renotify: Boolean(datos.etiqueta),
        icon: '/pwa/icono-192.png',
        badge: '/pwa/icono-192.png',
        lang: 'es',
        data: { url: datos.url || '/chat' },
      })
    }),
  )
})

/** Abre la conversación: en la ventana de la app si hay una (sin recargarla), si no, en una nueva. */
sw.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL((e.notification.data as { url?: string } | null)?.url || '/chat', sw.location.origin)
  if (url.origin !== sw.location.origin) return
  e.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const ventana = ventanas.find((c) => new URL(c.url).origin === url.origin)
      if (!ventana) return sw.clients.openWindow(url.href)
      ventana.postMessage({ tipo: 'abrir', url: url.pathname + url.search })
      return ventana.focus()
    }),
  )
})
