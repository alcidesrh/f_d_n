/**
 * La app instalable: registra el service worker (`src/service-worker.ts`),
 * avisa cuando hay una versión nueva sin aplicarla sola (recargar en medio de
 * una venta la perdería), guarda el aviso de instalación del navegador y abre
 * la conversación al tocar una notificación. Estado de toda la app, no de un
 * usuario.
 */
import { goto } from '$app/navigation'
import { GUIA_IOS, pideGuiaIos, rutaDeAviso } from '#lib/dominio/pwa/pwa.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { alTocarAvisoNativo, esAppNativa } from './nativo.ts'

interface AvisoInstalacion extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Una taquilla puede pasar días abierta: se buscan versiones nuevas cada hora. */
const UNA_HORA = 60 * 60 * 1000

function instalada(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

class AppInstalable {
  /** Hay una versión nueva esperando a que la acepten. */
  versionNueva = $state(false)
  #aviso = $state<AvisoInstalacion | null>(null)
  #guiaIos = $state(false)
  /** Se puede ofrecer «Instalar la app» (no dentro de la app del teléfono). */
  puedeInstalar = $derived(this.#aviso !== null || this.#guiaIos)
  #esperando: ServiceWorker | null = null
  #iniciada = false

  iniciar() {
    if (this.#iniciada || typeof window === 'undefined') return
    this.#iniciada = true
    if (!esAppNativa()) {
      this.#guiaIos = pideGuiaIos(navigator.userAgent, navigator.maxTouchPoints, instalada())
      addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault()
        if (!instalada()) this.#aviso = e as AvisoInstalacion
      })
      addEventListener('appinstalled', () => {
        this.#aviso = null
        this.#guiaIos = false
      })
    }
    // El service worker avisa que tocaron una notificación con la app abierta: se navega sin recargar.
    navigator.serviceWorker?.addEventListener('message', (e: MessageEvent<{ tipo?: string; url?: string }>) => {
      const ruta = e.data?.tipo === 'abrir' ? rutaDeAviso(e.data) : null
      if (ruta) void goto(ruta)
    })
    // Lo mismo en la app del teléfono: el aviso lo mostró Android.
    void alTocarAvisoNativo((ruta) => void goto(ruta)).catch(() => undefined)
    void this.#registrar()
  }

  async #registrar() {
    // En `npm run dev` no hay service worker: Vite sirve los módulos sueltos.
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
    try {
      const reg = await navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      const revisar = () => {
        // Hay una versión esperando y ya otra controla la página: es una actualización, no la primera vez.
        if (reg.waiting && navigator.serviceWorker.controller) {
          this.#esperando = reg.waiting
          this.versionNueva = true
        }
      }
      revisar()
      reg.addEventListener('updatefound', () => {
        const nuevo = reg.installing
        nuevo?.addEventListener('statechange', () => nuevo.state === 'installed' && revisar())
      })
      setInterval(() => void reg.update().catch(() => undefined), UNA_HORA)
    } catch {
      // Sin service worker la app funciona igual; solo no avisa con la app cerrada.
    }
  }

  /** Aplica la versión nueva: el service worker toma el control y la página se recarga. */
  actualizar() {
    const nuevo = this.#esperando
    if (!nuevo) return location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
    nuevo.postMessage({ tipo: 'saltar' })
  }

  posponer() {
    this.versionNueva = false
  }

  async instalar() {
    const aviso = this.#aviso
    if (!aviso) {
      if (this.#guiaIos) avisos.mostrar('info', GUIA_IOS, 9000)
      return
    }
    await aviso.prompt()
    // El aviso del navegador sirve una sola vez, se acepte o no.
    this.#aviso = null
  }
}

export const appInstalable = new AppInstalable()
