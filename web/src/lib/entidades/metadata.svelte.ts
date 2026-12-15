/**
 * Mantiene al día la metadata que guarda esta pestaña: el schema de la API
 * (`esquema`). Se entera de una revisión nueva por Mercure (tópico público
 * `/metadata`) y al volver a la pestaña; entonces pide el manifiesto y:
 *
 * - si la huella del schema es otra, o la revisión pidió recargar todo, lo
 *   vuelve a pedir (las pantallas abiertas lo toman al volver a cargarse);
 * - si la revisión se publicó con aviso, ofrece «Recargar» con la nota.
 *
 * La configuración de cada entidad no se guarda: se pide al abrir cada lista.
 */
import { http } from '#lib/api/http.ts'
import { suscribir } from '#lib/api/mercure.ts'
import type { ResumenPublicacion, SolicitudPublicacion } from '#lib/dominio/metadata/publicacion.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { esquema } from './esquema.svelte.ts'

interface Manifiesto {
  revision: number
  esquema: { revision: number; huella: string }
  configs: Record<string, number>
  /** Última revisión que pidió recargar todo (0: ninguna). */
  completa: number
  /** Última revisión publicada con aviso. */
  aviso: { revision: number; nota: string | null } | null
}

const CLAVE_HUELLA = 'fdn:esquema-huella'

export const fetchPublicacion = () => http.get<ResumenPublicacion>('/metadata/publicacion')
/** Sin nada que publicar (ni aviso ni recarga), el backend responde 409. */
export const publicarMetadata = (s: SolicitudPublicacion) => http.post<ResumenPublicacion>('/metadata/publicacion', s)

class Metadata {
  /** La última revisión que vio esta pestaña; null antes del primer manifiesto. */
  revision = $state<number | null>(null)
  #desuscribir: (() => void) | null = null
  #espera: ReturnType<typeof setTimeout> | undefined
  #pidiendo = false

  iniciar() {
    if (this.#desuscribir) return
    void this.#revisar(true)
    const alSuscribir = suscribir('/metadata', (d) => {
      const r = typeof d === 'number' ? d : Number((d as { revision?: unknown } | null)?.revision)
      if (Number.isFinite(r) && (this.revision === null || r > this.revision)) this.#pronto()
    })
    const alVolver = () => document.visibilityState === 'visible' && this.#pronto()
    document.addEventListener('visibilitychange', alVolver)
    this.#desuscribir = () => {
      alSuscribir()
      document.removeEventListener('visibilitychange', alVolver)
    }
  }

  detener() {
    this.#desuscribir?.()
    this.#desuscribir = null
    clearTimeout(this.#espera)
  }

  /** Avisos seguidos se juntan en una sola consulta. */
  #pronto() {
    clearTimeout(this.#espera)
    this.#espera = setTimeout(() => void this.#revisar(false), 800)
  }

  async #revisar(primera: boolean) {
    if (this.#pidiendo) return
    this.#pidiendo = true
    try {
      const m = await http.get<Manifiesto>('/metadata', { silent: true })
      const antes = this.revision
      let huella: string | null = null
      try {
        huella = sessionStorage.getItem(CLAVE_HUELLA)
      } catch {
        huella = null
      }
      const completa = antes !== null && m.completa > antes
      if (completa || (huella !== null && huella !== m.esquema.huella)) await esquema.recargar()
      try {
        sessionStorage.setItem(CLAVE_HUELLA, m.esquema.huella)
      } catch {
        // sin espacio: se compara la próxima vez
      }
      this.revision = m.revision
      if (!primera && antes !== null && m.aviso && m.aviso.revision > antes) {
        const nota = m.aviso.nota ? `\n${m.aviso.nota}` : ''
        avisos.conAccion('info', `Hay una configuración nueva del sistema.${nota}`, { texto: 'Recargar', hacer: () => location.reload() })
      }
    } catch {
      // Sin manifiesto: se intenta al próximo aviso.
    } finally {
      this.#pidiendo = false
    }
  }
}

export const metadata = new Metadata()
