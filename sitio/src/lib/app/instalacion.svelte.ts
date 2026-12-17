/**
 * La página como app del teléfono (PWA), sin tienda ni APK. En Android y en
 * computadoras con Chrome o Edge el navegador avisa que se puede instalar
 * (`beforeinstallprompt`): se guarda ese aviso y la página ofrece su propio
 * botón. En iPhone no hay aviso: el botón muestra los pasos de «Compartir».
 * Ya instalada (abierta como app), no se ofrece nada.
 */
import { esIos } from './instalacion.ts'

interface AvisoInstalacion extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

class Instalacion {
  #aviso = $state<AvisoInstalacion | null>(null)
  #instalada = $state(false)
  #ios = $state(false)
  #iniciada = false
  /** Diálogo con los pasos del iPhone (lo dibuja `PasosIos` en el marco de la página). */
  pasos = $state(false)

  /** Escucha el aviso del navegador: llamar lo antes posible, el aviso llega una sola vez. */
  iniciar() {
    if (this.#iniciada || typeof window === 'undefined') return
    this.#iniciada = true
    const nav = navigator as Navigator & { standalone?: boolean }
    this.#instalada = matchMedia('(display-mode: standalone)').matches || nav.standalone === true
    this.#ios = esIos(nav.userAgent, nav.maxTouchPoints ?? 0)
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      this.#aviso = e as AvisoInstalacion
    })
    addEventListener('appinstalled', () => {
      this.#instalada = true
      this.#aviso = null
    })
  }

  /** Hay algo que ofrecer: el aviso del navegador o los pasos del iPhone. */
  get disponible(): boolean {
    return !this.#instalada && (this.#aviso !== null || this.#ios)
  }

  /** En iPhone se instala a mano: hay que mostrar los pasos. */
  get manual(): boolean {
    return this.#aviso === null && this.#ios
  }

  /**
   * Abre el diálogo del navegador o, en iPhone, los pasos. El aviso sirve una
   * sola vez, se acepte o no.
   */
  async instalar(): Promise<void> {
    const aviso = this.#aviso
    if (!aviso) {
      if (this.#ios) this.pasos = true
      return
    }
    this.#aviso = null
    await aviso.prompt()
    const { outcome } = await aviso.userChoice
    if (outcome === 'accepted') this.#instalada = true
  }
}

export const instalacion = new Instalacion()
