/** Transporte del traslado de boletos (ADR-079), bajo la gestión de salidas. */
import { config } from '@/core/config'
import { useSessionStore } from '@/core/auth/session'
import { HttpError, http } from '@/core/http'
import type {
  FiltroCandidatas,
  ModoTraslado,
  PedidoTraslado,
  ResultadoTraslado,
  SalidaCandidata,
  VistaTraslado,
} from './types'

const BASE = '/gestion-salidas'

/** Los dos croquis con sus boletos: `bus` = id del bus nuevo; `salida` = id de la otra salida. */
export const fetchVistaTraslado = (salidaId: number, modo: ModoTraslado, destinoId: number) =>
  http.get<VistaTraslado>(`${BASE}/${salidaId}/traslado?${modo}=${destinoId}`)

/** Salidas a las que se pueden pasar pasajeros (de las empresas donde el usuario edita salidas). */
export function fetchCandidatas(salidaId: number, filtro: FiltroCandidatas = {}) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(filtro)) if (v) q.set(k, String(v))
  const qs = q.toString()
  return http.get<{ items: SalidaCandidata[] }>(
    `${BASE}/${salidaId}/traslado/salidas${qs ? `?${qs}` : ''}`,
  )
}

export const guardarTraslado = (salidaId: number, pedido: PedidoTraslado) =>
  http.post<ResultadoTraslado>(`${BASE}/${salidaId}/traslado`, pedido)

/** PDF del informe como `Blob` (lleva el Bearer, por eso no es un enlace). */
export async function fetchInformeTraslado(traslado: string): Promise<Blob> {
  const token = useSessionStore().token
  const res = await fetch(`${config.restUrl}${BASE}/traslados/${traslado}/informe`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new HttpError(res.status, null, `HTTP ${res.status}`)
  return res.blob()
}
