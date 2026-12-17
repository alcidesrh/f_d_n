/*
 * El frontend anterior registró su service worker (Workbox) en /sw.js y sirve
 * su versión guardada aunque ya no exista. Cuando el navegador busca una
 * actualización de /sw.js recibe este: se instala sin esperar, borra las
 * cachés viejas, se da de baja y recarga las pestañas. La app nueva registra
 * entonces el suyo (/service-worker.js).
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const clave of await caches.keys()) await caches.delete(clave)
      await self.registration.unregister()
      for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url)
    })(),
  ),
)
