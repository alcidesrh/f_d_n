/**
 * La app instalada y sus notificaciones, en lo que no depende del navegador:
 * qué estado se muestra, a dónde lleva tocar un aviso y cómo se instala en
 * iPhone. El navegador y el teléfono se tocan en `lib/pwa`.
 */

/** Lo que se ve en «Mi cuenta» y en la barra del piloto. */
export type EstadoPush = 'no-disponible' | 'bloqueadas' | 'apagadas' | 'activas'

export type PermisoNativo = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied'

/** En la app del teléfono: lo que dicen el servidor, el permiso y el registro guardado. */
export function estadoNativo(e: { disponible: boolean; permiso: PermisoNativo; token: string | null; mio: boolean }): EstadoPush {
  if (!e.disponible) return 'no-disponible'
  if (e.permiso === 'denied') return 'bloqueadas'
  return e.permiso === 'granted' && e.token !== null && e.mio ? 'activas' : 'apagadas'
}

/** A dónde lleva tocar una notificación: solo rutas de la app (`/chat/7`), nunca otro sitio. */
export function rutaDeAviso(datos: unknown): string | null {
  const url = (datos as { url?: unknown } | null | undefined)?.url
  return typeof url === 'string' && /^\/(?!\/)/.test(url) && !url.includes('\\') ? url : null
}

/** La clave VAPID llega en base64url; `subscribe()` la quiere en bytes. */
export function claveEnBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

/** La suscripción se hizo con esta clave (si se regeneraron las VAPID, la vieja ya no sirve). */
export function mismaClave(actual: ArrayBuffer | null, clave: string): boolean {
  if (!actual) return true
  const a = new Uint8Array(actual)
  const b = claveEnBytes(clave)
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/** En iPhone o iPad Safari no ofrece instalar: se explica cómo. */
export const GUIA_IOS = 'En iPhone o iPad toca Compartir y luego «Agregar a pantalla de inicio».'

/** iPhone o iPad sin la app instalada. El iPad se presenta como Mac; lo delata la pantalla táctil. */
export function pideGuiaIos(userAgent: string, puntosTactiles: number, instalada: boolean): boolean {
  if (instalada) return false
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && puntosTactiles > 1)
}

/** Lo que la barra del piloto dice según el estado; nada si están activas. */
export function avisoDelTelefono(estado: EstadoPush | 'error' | null, error = ''): string | null {
  switch (estado) {
    case 'apagadas':
      return 'Las notificaciones están apagadas: no te avisarán de tus salidas con la app cerrada.'
    case 'bloqueadas':
      return 'Las notificaciones están bloqueadas. Permítelas en los ajustes del teléfono, en Aplicaciones, y toca Reintentar.'
    case 'no-disponible':
      return 'El servidor no tiene las notificaciones configuradas.'
    case 'error':
      return `No se pudieron activar las notificaciones: ${error}`
    default:
      return null
  }
}
