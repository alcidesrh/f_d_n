/** Tablero de gestión (`GET /api/tablero`, permiso `reporte.ventas`). */
import { http } from '#lib/api/http.ts'
import type { DiasTablero, DistribucionVentas, Tablero } from '#lib/dominio/tablero/types.ts'

/**
 * Las cifras suman las empresas pedidas; sin ninguna, todas las del alcance.
 * `silent`: la actualización automática no enciende la barra de carga.
 */
export function fetchTablero(dias: DiasTablero, empresas: number[], silent = false): Promise<Tablero> {
  const query = new URLSearchParams({ dias: String(dias) })
  if (empresas.length) query.set('empresas', empresas.join(','))
  return http.get<Tablero>(`/tablero?${query}`, { silent })
}

/** Reparto de lo vendido en un día o un rango (`AAAA-MM-DD`, ambos incluidos); sin empresas, todas las del alcance. */
export function fetchDistribucion(desde: string, hasta: string, empresas: number[], silent = false): Promise<DistribucionVentas> {
  const query = new URLSearchParams({ desde, hasta })
  if (empresas.length) query.set('empresas', empresas.join(','))
  return http.get<DistribucionVentas>(`/tablero/distribucion?${query}`, { silent })
}
