/**
 * Avisos del chat con la app cerrada: quién escribe y el inicio del mensaje.
 * En el navegador, Web Push y el service worker (`src/service-worker.ts`), que
 * los calla si la app está a la vista; en la app del teléfono, Firebase
 * (`nativo.ts`). Una taquilla es de varios usuarios: al cerrar sesión se
 * quitan, y al entrar otro usuario se quita la del anterior.
 */
import { http, request } from '#lib/api/http.ts'
import { claveEnBytes, mismaClave, type EstadoPush } from '#lib/dominio/pwa/pwa.ts'
import { antesDeCerrarSesion } from '#lib/estado/sesion.svelte.ts'
import { activarNativo, desactivarNativo, esAppNativa, revisarNativo } from './nativo.ts'

const BASE = '/chat/push'
const fondo = { silent: true } as const

function soportado(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** El registro del service worker, si la app lo tiene (en `npm run dev` no hay). */
async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!soportado()) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

const quitar = (endpoint: string) => request(BASE, { method: 'DELETE', body: { endpoint }, silent: true }).catch(() => undefined)

class Push {
  estado = $state<EstadoPush>('no-disponible')
  #conLogout = false

  #alSalir() {
    if (this.#conLogout) return
    this.#conLogout = true
    antesDeCerrarSesion(() => this.desactivar().catch(() => undefined))
  }

  /** Al entrar y al abrir «Mi cuenta»: el estado, y si este equipo quedó suscrito por otro usuario, lo da de baja. */
  async revisar(): Promise<EstadoPush> {
    this.#alSalir()
    if (esAppNativa()) return (this.estado = await revisarNativo())
    const reg = await registro()
    if (!reg) return (this.estado = 'no-disponible')
    const actual = await reg.pushManager.getSubscription()
    const { clave, mia } = await http.get<{ clave: string | null; mia: boolean }>(`${BASE}${actual ? `?endpoint=${encodeURIComponent(actual.endpoint)}` : ''}`, fondo)
    if (actual && !mia) {
      await quitar(actual.endpoint)
      await actual.unsubscribe()
    }
    if (!clave) return (this.estado = 'no-disponible')
    if (Notification.permission === 'denied') return (this.estado = 'bloqueadas')
    return (this.estado = actual && mia ? 'activas' : 'apagadas')
  }

  async activar(): Promise<EstadoPush> {
    this.#alSalir()
    if (esAppNativa()) return (this.estado = await activarNativo())
    const reg = await registro()
    if (!reg) return (this.estado = 'no-disponible')
    if ((await Notification.requestPermission()) !== 'granted') {
      return (this.estado = Notification.permission === 'denied' ? 'bloqueadas' : 'apagadas')
    }
    const { clave } = await http.get<{ clave: string | null }>(BASE, fondo)
    if (!clave) return (this.estado = 'no-disponible')
    let suscripcion = await reg.pushManager.getSubscription()
    if (suscripcion && !mismaClave(suscripcion.options.applicationServerKey, clave)) {
      await suscripcion.unsubscribe()
      suscripcion = null
    }
    suscripcion ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveEnBytes(clave) })
    await http.post(BASE, suscripcion.toJSON(), fondo)
    return (this.estado = 'activas')
  }

  /** Apagar en este equipo; también al cerrar sesión (antes del logout: después ya no hay token). */
  async desactivar(): Promise<void> {
    if (esAppNativa()) await desactivarNativo()
    else {
      const actual = await (await registro())?.pushManager.getSubscription()
      if (actual) {
        await quitar(actual.endpoint)
        await actual.unsubscribe().catch(() => undefined)
      }
    }
    if (this.estado === 'activas') this.estado = 'apagadas'
  }

  /**
   * Al entrar al shell. En la app del teléfono se piden una vez, como en las de
   * pilotos y agencias; en el navegador solo se revisa (se activan en «Mi cuenta»).
   */
  async alEntrar(): Promise<void> {
    const estado = await this.revisar().catch(() => 'no-disponible' as const)
    if (esAppNativa() && estado === 'apagadas') await this.activar().catch(() => undefined)
  }
}

export const push = new Push()
