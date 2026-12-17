/**
 * Carrito: los asientos apartados en el backend al pulsar «Pagar asientos»
 * (ADR-023). El token vive en `sessionStorage`: sobrevive a la vuelta del
 * banco (3-D Secure) en la misma pestaña, y otra pestaña empieza su propia compra.
 */
import * as api from '#lib/dominio/api.ts'
import type { Carrito as DatosCarrito, ViajePedido } from '#lib/dominio/tipos.ts'

const CLAVE = 'fdn.carrito'

function leerToken(): string | null {
  try {
    return sessionStorage.getItem(CLAVE)
  } catch {
    return null
  }
}

function guardarToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(CLAVE, token)
    else sessionStorage.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento el carrito dura lo que la pestaña.
  }
}

class Carrito {
  token = $state<string | null>(typeof window === 'undefined' ? null : leerToken())
  datos = $state.raw<DatosCarrito | null>(null)
  ocupado = $state(false)

  viajes = $derived(this.datos?.viajes ?? [])
  vacio = $derived(this.viajes.length === 0)
  asientos = $derived(this.viajes.reduce((n, v) => n + v.asientos.length, 0))

  private aplicar(c: DatosCarrito) {
    this.datos = c
    this.token = c.token
    guardarToken(c.token)
  }

  async refrescar() {
    if (!this.token) return
    try {
      this.aplicar(await api.verCarrito(this.token))
    } catch {
      this.olvidar()
    }
  }

  /** Aparta todo (ida y regreso) o nada: si otro tomó algún asiento, `ErrorPublico` 409 con los conflictos. */
  async reservar(pedido: ViajePedido[]) {
    this.ocupado = true
    try {
      this.aplicar(await api.reservar(pedido, this.token))
    } finally {
      this.ocupado = false
    }
  }

  /** Suelta los asientos (al volver a elegir): otros pueden tomarlos. */
  async vaciar() {
    if (this.token && !this.vacio) await api.vaciar(this.token).catch(() => undefined)
    if (this.datos) this.datos = { ...this.datos, viajes: [], total: null, expira: null }
  }

  /** Tras comprar (o si venció): el próximo viaje usa otro token. */
  olvidar() {
    this.datos = null
    this.token = null
    guardarToken(null)
  }
}

export const carrito = new Carrito()
