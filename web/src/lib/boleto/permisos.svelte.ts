/** Qué puede hacer el usuario con un boleto vendido (lo resuelve el backend, que conoce al administrador). */
import type { PermisosBoleto } from '#lib/dominio/venta/types.ts'
import { fetchPermisosBoleto } from '#lib/venta/api.ts'

class Permisos {
  valor = $state.raw<PermisosBoleto | null>(null)
  #pedido: Promise<void> | null = null
  get anular() { return this.valor?.anular ?? false }
  get reasignar() { return this.valor?.reasignar ?? false }
  get cancelar() { return this.valor?.cancelar ?? false }
  /** Pide los permisos si aún no están; sin respuesta, sin opciones. */
  cargar() {
    return (this.#pedido ??= fetchPermisosBoleto()
      .then((p) => void (this.valor = p))
      .catch(() => void (this.valor = { anular: false, reasignar: false, cancelar: false })))
  }
  olvidar() {
    this.valor = null
    this.#pedido = null
  }
}
export const permisosBoleto = new Permisos()
