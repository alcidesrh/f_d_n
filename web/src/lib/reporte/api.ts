/** Transporte de los reportes de venta (`/api/reportes/*`) y de encomiendas (`/api/reportes/encomiendas/*`). */
import { blob, http } from '#lib/api/http.ts'
import type { ReporteEncomiendaId } from '#lib/dominio/reporte/encomienda.ts'
import type { FormatoReporte, OpcionesReporte, OpcionesReporteEncomienda, ResumenEncomienda } from '#lib/dominio/reporte/tipos.ts'

export type ReporteVentaId = 'cuadre-venta-boletos' | 'detalle-factura-boletos' | 'cuadre-voucher'

export const fetchOpciones = () => http.get<OpcionesReporte>('/reportes/opciones')

/** Las cifras de la vista previa; en silencio, porque se consulta al cambiar cada parámetro. */
export const fetchResumen = <T>(id: ReporteVentaId, query: string) => http.get<T>(`/reportes/${id}?${query}&formato=resumen`, { silent: true })

export const fetchArchivo = (id: ReporteVentaId, query: string, formato: FormatoReporte) => blob(`/reportes/${id}?${query}&formato=${formato}`)

const ENC = '/reportes/encomiendas'

export const fetchOpcionesEncomienda = () => http.get<OpcionesReporteEncomienda>(`${ENC}/opciones`)

export const fetchResumenEncomienda = (id: ReporteEncomiendaId, query: string) => http.get<ResumenEncomienda>(`${ENC}/${id}?${query}&formato=resumen`, { silent: true })

export const fetchArchivoEncomienda = (id: ReporteEncomiendaId, query: string, formato: FormatoReporte) => blob(`${ENC}/${id}?${query}&formato=${formato}`)
