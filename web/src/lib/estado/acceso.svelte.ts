/**
 * Lo que puede hacer quien tiene sesión (`GET /api/me/acceso`). Solo decide
 * qué se muestra: quien autoriza es siempre el backend. Se refresca al volver
 * a la pestaña; si cambia la huella, se recargan los menús.
 */
import { http } from '#lib/api/http.ts'
import { debeElegirEstacion, enTodasLasEmpresas, puedeEntrar, puedeRecurso, tiene } from '#lib/dominio/acceso/reglas.ts'
import type { Exige, MiAcceso } from '#lib/dominio/acceso/tipos.ts'

class Acceso {
  datos = $state<MiAcceso | null>(null)
  /** El selector de estación de trabajo, abierto a pedido. */
  eligiendoEstacion = $state(false)
  cargado = $derived(this.datos !== null)
  estacionTrabajo = $derived(this.datos?.estacionTrabajo ?? null)
  estaciones = $derived(this.datos?.estaciones ?? [])
  debeElegirEstacion = $derived(debeElegirEstacion(this.datos))
  #pendiente: Promise<MiAcceso | null> | null = null
  #alCambiar = new Set<() => void>()

  cargar(): Promise<MiAcceso | null> {
    this.#pendiente ??= http
      .get<MiAcceso>('/me/acceso', { silent: true })
      .then((d) => {
        const cambio = this.datos !== null && this.datos.huella !== d.huella
        this.datos = d
        if (cambio) this.#alCambiar.forEach((f) => f())
        return d
      })
      .catch(() => this.datos)
      .finally(() => (this.#pendiente = null))
    return this.#pendiente
  }

  async asegurar() {
    return this.datos ?? (await this.cargar())
  }

  async elegirEstacion(id: number) {
    this.datos = await http.put<MiAcceso>('/me/estacion-trabajo', { estacion: id })
    this.#alCambiar.forEach((f) => f())
  }

  alCambiar(f: () => void) {
    this.#alCambiar.add(f)
    return () => this.#alCambiar.delete(f)
  }

  puede = (exige: Exige | undefined) => tiene(this.datos, exige)
  puedeRecurso = (entidad: string, op: 'ver' | 'editar' | 'eliminar') => puedeRecurso(this.datos, entidad, op)
  enTodasLasEmpresas = (codigo: string) => enTodasLasEmpresas(this.datos, codigo)
  puedeEntrar = (ruta: Parameters<typeof puedeEntrar>[1]) => puedeEntrar(this.datos, ruta)
}

export const acceso = new Acceso()
