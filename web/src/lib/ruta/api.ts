/** Gestión de rutas (`/api/gestion-rutas/*`): ver con `salida.ver`, editar con `ruta.editar` (ADR-030). */
import { http } from '#lib/api/http.ts'
import type { OpcionesRutas, RutaDetalle, RutaFila, RutaPayload } from '#lib/dominio/ruta/tipos.ts'

const BASE = '/gestion-rutas'

/** Las que coinciden con `q` y, si se dan, con su origen y su destino (`truncado` si hay más del límite). */
export function fetchRutas(q: string, inactivas: boolean, origen: number | null, destino: number | null) {
  const p = new URLSearchParams({ q, inactivas: inactivas ? '1' : '0' })
  if (origen) p.set('origen', String(origen))
  if (destino) p.set('destino', String(destino))
  return http.get<{ items: RutaFila[]; truncado: boolean; puedeEditar: boolean }>(`${BASE}?${p}`)
}

export const fetchOpcionesRutas = () => http.get<OpcionesRutas>(`${BASE}/opciones`)
export const fetchRuta = (id: number) => http.get<RutaDetalle>(`${BASE}/${id}`)
export const crearRuta = (p: RutaPayload) => http.post<RutaDetalle>(BASE, p)
export const guardarRuta = (id: number, p: RutaPayload) => http.put<RutaDetalle>(`${BASE}/${id}`, p)
/** Copia inactiva; con `invertir`, la de regreso. */
export const duplicarRuta = (id: number, invertir: boolean) => http.post<RutaDetalle>(`${BASE}/${id}/duplicar`, { invertir })
export const eliminarRuta = (id: number) => http.delete<null>(`${BASE}/${id}`)
