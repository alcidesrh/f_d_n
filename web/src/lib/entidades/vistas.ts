/** Cómo dejó cada listado quien lo usa (filtros, orden, página, alto de filas), mientras la pestaña esté abierta. */
import type { Densidad } from '#lib/dominio/entidades/listado.ts'
import type { OrderCondition } from '#lib/dominio/entidades/tipos.ts'

export interface VistaListado {
  filtros: Record<string, unknown>
  modo: 'y' | 'o'
  orden: OrderCondition[]
  pagina: number
  tam: number | null
  filtrosAbiertos: boolean
  /** La que eligió quien mira; sin elegir, la configurada. */
  densidad: Densidad | null
}

const vistas = new Map<string, VistaListado>()

export const vistaDe = (entidad: string): VistaListado =>
  vistas.get(entidad) ?? { filtros: {}, modo: 'y', orden: [], pagina: 1, tam: null, filtrosAbiertos: false, densidad: null }

export const guardarVista = (entidad: string, v: VistaListado) => vistas.set(entidad, v)

/** Tras guardar la configuración de la entidad: el listado vuelve a abrir con lo configurado (filas por página, densidad, filtros). */
export const olvidarVista = (entidad: string) => vistas.delete(entidad)
