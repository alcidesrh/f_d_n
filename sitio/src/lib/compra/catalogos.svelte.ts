/** Lo que configura la venta en línea (cierre, máximo de asientos…): se pide una vez por visita. */
import * as api from '#lib/dominio/api.ts'
import type { Catalogos } from '#lib/dominio/tipos.ts'

export const MAX_ASIENTOS_DEFECTO = 10

class Configuracion {
  valor = $state<Catalogos | null>(null)
  private pidiendo: Promise<Catalogos | null> | null = null

  get maxAsientos() {
    return this.valor?.maxAsientos ?? MAX_ASIENTOS_DEFECTO
  }

  /** Una sola petición aunque la pidan varios componentes a la vez; si falla, se reintenta la próxima. */
  async cargar(): Promise<Catalogos | null> {
    if (this.valor) return this.valor
    this.pidiendo ??= api.catalogos().catch(() => null)
    this.valor = await this.pidiendo
    if (!this.valor) this.pidiendo = null
    return this.valor
  }
}

export const configuracion = new Configuracion()
