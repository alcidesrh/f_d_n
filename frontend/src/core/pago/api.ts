/** Transporte de «Transacciones con tarjeta» (`/api/pagos/*`, `pago.ver` y `pago.reembolsar`, ADR-075) y de «Cobros por enlace» (ADR-077). */
import { http, request } from '@/core/http'
import type {
  DetalleTransaccion,
  EmpresaPagos,
  EnlaceCobro,
  OpcionesEnlaces,
  PaginaTransacciones,
  Reembolso,
  SolicitudEnlace,
} from './types'

export const fetchEmpresasPagos = () => http.get<{ empresas: EmpresaPagos[]; simulada: boolean }>('/pagos/empresas')

export const buscarTransacciones = (query: string) => http.get<PaginaTransacciones>(`/pagos/transacciones?${query}`)

export const fetchTransaccion = (empresa: number, id: string) =>
  http.get<DetalleTransaccion>(`/pagos/transacciones/${empresa}/${encodeURIComponent(id)}`)

/** `monto` en quetzales con punto decimal (`"125.50"`). */
export const reembolsarTransaccion = (empresa: number, id: string, monto: string, motivo: string) =>
  request<{ reembolso: Reembolso; detalle: DetalleTransaccion }>(`/pagos/transacciones/${empresa}/${encodeURIComponent(id)}/reembolso`, {
    method: 'POST',
    body: { monto, motivo },
  })

/** La devolución sin respuesta `fila` queda rechazada, o aprobada si la pasarela la muestra. */
export const marcarNoSalio = (empresa: number, id: string, fila: number, motivo: string) =>
  request<{ reembolso: Reembolso; detalle: DetalleTransaccion }>(
    `/pagos/transacciones/${empresa}/${encodeURIComponent(id)}/reembolso/${fila}/no-salio`,
    { method: 'POST', body: { motivo } },
  )

// Cobros por enlace (`pago.enlace`, ADR-077).

export const fetchOpcionesEnlaces = () => http.get<OpcionesEnlaces>('/pagos/enlaces/opciones')

export const fetchEnlaces = (empresa: number) => http.get<{ items: EnlaceCobro[] }>(`/pagos/enlaces?empresa=${empresa}`)

export const generarEnlace = (solicitud: SolicitudEnlace) =>
  request<EnlaceCobro>('/pagos/enlaces', { method: 'POST', body: solicitud })

export const anularEnlace = (id: number) => request<EnlaceCobro>(`/pagos/enlaces/${id}/anular`, { method: 'POST' })

export const facturarEnlace = (id: number) => request<EnlaceCobro>(`/pagos/enlaces/${id}/factura`, { method: 'POST' })

/** Razón social del NIT en la SAT (404 si no existe, 502 si la SAT no responde). */
export const consultarNitEnlace = (nit: string) =>
  http.get<{ nit: string; nombre: string }>(`/pagos/enlaces/nit?nit=${encodeURIComponent(nit)}`)
