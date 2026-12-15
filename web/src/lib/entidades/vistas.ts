/** Cómo dejó cada listado quien lo usa (filtros, orden, página), mientras la pestaña esté abierta. */
import type { OrderCondition } from '#lib/dominio/entidades/tipos.ts'

export interface VistaListado {
  filtros: Record<string, unknown>
  modo: 'y' | 'o'
  orden: OrderCondition[]
  pagina: number
  tam: number | null
  filtrosAbiertos: boolean
}

const vistas = new Map<string, VistaListado>()

export const vistaDe = (entidad: string): VistaListado =>
  vistas.get(entidad) ?? { filtros: {}, modo: 'y', orden: [], pagina: 1, tam: null, filtrosAbiertos: false }

export const guardarVista = (entidad: string, v: VistaListado) => vistas.set(entidad, v)
