/** Transporte de la gestión de salidas (`/api/gestion-salidas/*`, permisos `salida.*`). */
import { blob, http, request } from '#lib/api/http.ts'
import type {
  Calendario,
  CambioSalida,
  DetalleSalida,
  Esquema,
  EsquemaPayload,
  OpcionesSalidas,
  PaginaSalidas,
  ProgramacionPayload,
  Propagacion,
  ResultadoOperacion,
  ResultadoProgramacion,
  RutaOpcion,
  SalidaFila,
  SalidaRef,
  TipoManifiesto,
  VistaPrevia,
} from '#lib/dominio/salida/types.ts'

const BASE = '/gestion-salidas'

export const fetchSalidas = (query: string, silent = false) => http.get<PaginaSalidas>(`${BASE}?${query}`, { silent })
export const fetchCalendario = (query: string, silent = false) => http.get<Calendario>(`${BASE}/calendario?${query}`, { silent })
export const fetchOpciones = () => http.get<OpcionesSalidas>(`${BASE}/opciones`)
/** Lo que haría «Crear» con este formulario, sin crear nada (ADR-024). */
export const vistaPrevia = (p: ProgramacionPayload) => http.post<VistaPrevia>(`${BASE}/programacion/vista-previa`, p, { silent: true })
export const programar = (p: ProgramacionPayload) => http.post<ResultadoProgramacion>(`${BASE}/programacion`, p)
export const fetchEsquemas = () => http.get<{ items: Esquema[] }>(`${BASE}/esquemas`)
export const guardarEsquema = (id: number, e: EsquemaPayload) => request<Esquema>(`${BASE}/esquemas/${id}`, { method: 'PUT', body: e })
export const eliminarEsquema = (id: number) => http.delete<{ id: number }>(`${BASE}/esquemas/${id}`)

export const fetchPropagacion = (id: number) => http.get<Propagacion>(`${BASE}/${id}/propagacion`)
export const editarSalida = (id: number, cambio: CambioSalida) => request<ResultadoOperacion>(`${BASE}/${id}`, { method: 'PUT', body: cambio })
/** Pausa o reanuda la venta en todos los canales. */
export const pausarVenta = (id: number, pausada: boolean) => request<SalidaRef & { ventaPausada: boolean }>(`${BASE}/${id}/venta`, { method: 'PUT', body: { pausada } })
export const anularSalida = (id: number, propagar: boolean) => http.post<ResultadoOperacion>(`${BASE}/${id}/anular`, { propagar })
export const eliminarSalida = (id: number, propagar: boolean) => http.delete<ResultadoOperacion>(`${BASE}/${id}${propagar ? '?propagar=1' : ''}`)
/** Borra varias; las que tienen asientos, historial o ya salieron vuelven en `omitidas`. */
export const eliminarSalidas = (ids: number[]) => http.post<ResultadoOperacion>(`${BASE}/eliminar`, { ids })
/** La salida como fila del listado (para las acciones desde el calendario u otra pantalla). */
export const fetchFila = (id: number) => http.get<SalidaFila>(`${BASE}/${id}`)
export const fetchDetalle = (id: number) => http.get<DetalleSalida>(`${BASE}/${id}/detalle`)
export const fetchManifiestoPdf = (id: number, tipo: TipoManifiesto) => blob(`${BASE}/${id}/manifiesto/${tipo}`)

/** Rutas que coinciden con `q` y las de `ids` (la ya elegida), nunca todas. */
export const buscarRutas = (q: string, ids: number[] = []) => http.get<{ items: RutaOpcion[] }>(`/gestion-rutas/buscar?${new URLSearchParams({ q, ids: ids.join(',') })}`, { silent: true })
