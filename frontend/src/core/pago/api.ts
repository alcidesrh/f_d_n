/** Transporte de «Transacciones con tarjeta» (`/api/pagos/*`, `pago.ver` y `pago.reembolsar`, ADR-075). */
import { http, request } from '@/core/http'
import type { DetalleTransaccion, EmpresaPagos, PaginaTransacciones, Reembolso } from './types'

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
