/**
 * Las alertas de afectaciones de la sesión: las graves y urgentes de los tipos
 * con alerta (las que reportan los pilotos). El aviso sale al entrar y cada
 * vez que llega una nueva; quien la revisa no la vuelve a ver en esta sesión,
 * pero sí en la siguiente mientras siga sin resolver.
 */
import { CADA_MS, porMostrar } from '#lib/dominio/afectacion/alertas.ts'
import type { AlertaAfectacion } from '#lib/dominio/afectacion/tipos.ts'
import { fetchAlertas } from './api.ts'

class Alertas {
  alertas = $state.raw<AlertaAfectacion[]>([])
  revisadas = $state.raw<ReadonlySet<number>>(new Set())
  activa = $state(false)
  pendientes = $derived(porMostrar(this.alertas, this.revisadas))
  #reloj: ReturnType<typeof setInterval> | null = null

  async cargar() {
    try {
      this.alertas = (await fetchAlertas()).alertas
    } catch {
      // Sin respuesta se queda con las de antes; la próxima vuelta lo reintenta.
    }
  }

  iniciar() {
    if (this.#reloj) return
    this.activa = true
    void this.cargar()
    this.#reloj = setInterval(() => void this.cargar(), CADA_MS)
  }

  detener() {
    if (this.#reloj) clearInterval(this.#reloj)
    this.#reloj = null
    this.activa = false
  }

  revisar(ids: number[]) {
    this.revisadas = new Set([...this.revisadas, ...ids])
  }
}

export const alertasAfectacion = new Alertas()
