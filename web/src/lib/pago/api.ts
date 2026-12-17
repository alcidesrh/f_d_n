/** Transacciones con tarjeta (`/api/pagos/*`, `pago.ver` y `pago.reembolsar`) y cobros por enlace (`pago.enlace`). */
import { http } from '#lib/api/http.ts'
import type { DetalleTransaccion, EmpresaPagos, EnlaceCobro, OpcionesEnlaces, PaginaTransacciones, Reembolso, SolicitudEnlace } from '#lib/dominio/pago/tipos.ts'

export const fetchEmpresasPagos = () => http.get<{ empresas: EmpresaPagos[]; simulada: boolean }>('/pagos/empresas')
export const buscarTransacciones = (query: string) => http.get<PaginaTransacciones>(`/pagos/transacciones?${query}`)
export const fetchTransaccion = (empresa: number, id: string) => http.get<DetalleTransaccion>(`/pagos/transacciones/${empresa}/${encodeURIComponent(id)}`)

/** `monto` en quetzales con punto decimal (`"125.50"`). */
export const reembolsarTransaccion = (empresa: number, id: string, monto: string, motivo: string) =>
  http.post<{ reembolso: Reembolso; detalle: DetalleTransaccion }>(`/pagos/transacciones/${empresa}/${encodeURIComponent(id)}/reembolso`, { monto, motivo })

/** La devolución sin respuesta `fila` queda rechazada, o aprobada si la pasarela la muestra. */
export const marcarNoSalio = (empresa: number, id: string, fila: number, motivo: string) =>
  http.post<{ reembolso: Reembolso; detalle: DetalleTransaccion }>(`/pagos/transacciones/${empresa}/${encodeURIComponent(id)}/reembolso/${fila}/no-salio`, { motivo })

export const fetchOpcionesEnlaces = () => http.get<OpcionesEnlaces>('/pagos/enlaces/opciones')
export const fetchEnlaces = (empresa: number) => http.get<{ items: EnlaceCobro[] }>(`/pagos/enlaces?empresa=${empresa}`)
export const generarEnlace = (s: SolicitudEnlace) => http.post<EnlaceCobro>('/pagos/enlaces', s)
export const anularEnlace = (id: number) => http.post<EnlaceCobro>(`/pagos/enlaces/${id}/anular`)
export const facturarEnlace = (id: number) => http.post<EnlaceCobro>(`/pagos/enlaces/${id}/factura`)
/** Razón social del NIT en la SAT (404 si no existe, 502 si la SAT no responde). */
export const consultarNitEnlace = (nit: string) => http.get<{ nit: string; nombre: string }>(`/pagos/enlaces/nit?nit=${encodeURIComponent(nit)}`)
