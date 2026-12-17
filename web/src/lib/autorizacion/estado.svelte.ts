/**
 * Autorizaciones de quien tiene sesión (ADR-040): el resumen de la cabecera,
 * el bloqueo que se le ofrece convertir en solicitud (el diálogo vive en el
 * shell) y un contador que sube con cada aviso para refrescar las pantallas.
 */
import { fetchResumen } from './api.ts'
import { bloqueoAutorizable } from './reglas.ts'
import type { Autorizable, ResumenAutorizaciones } from './tipos.ts'

class Autorizaciones {
  resumen = $state<ResumenAutorizaciones | null>(null)
  ofrecida = $state<{ autorizable: Autorizable; mensaje: string } | null>(null)
  cambios = $state(0)

  async cargarResumen() {
    try {
      this.resumen = await fetchResumen()
    } catch {
      // Sin resumen la campana queda sin número.
    }
  }

  /** Si el error admite autorización, ofrece pedirla y devuelve true (quien llama omite su aviso). */
  ofrecer(error: unknown): boolean {
    const bloqueo = bloqueoAutorizable(error)
    if (!bloqueo) return false
    this.ofrecida = bloqueo
    return true
  }

  ofrecerDirecto(autorizable: Autorizable, mensaje: string) {
    this.ofrecida = { autorizable, mensaje }
  }

  cerrar() {
    this.ofrecida = null
  }

  alAvisar() {
    this.cambios++
    void this.cargarResumen()
  }
}

export const autorizaciones = new Autorizaciones()
