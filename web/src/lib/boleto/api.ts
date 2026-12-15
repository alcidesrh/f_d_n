/** Listado de boletos (`/api/boletos`, permiso `boleto.ver`; cancelar y revertir con `boleto.cancelar`). */
import { blob, http } from '#lib/api/http.ts'
import type { DetalleBoleto, OpcionesBoletos, PaginaBoletos } from '#lib/dominio/boleto/types.ts'

const BASE = '/boletos'

export const fetchOpcionesBoletos = () => http.get<OpcionesBoletos>(`${BASE}/opciones`)
export const fetchBoletosListado = (query: string) => http.get<PaginaBoletos>(`${BASE}?${query}`)
export const fetchDetalleBoleto = (id: number) => http.get<DetalleBoleto>(`${BASE}/${id}`)
export const cancelarBoleto = (id: number, motivo: string) => http.post<{ id: number; estado: string }>(`${BASE}/${id}/cancelar`, { motivo })
export const revertirBoleto = (id: number) => http.post<{ id: number; estado: string }>(`${BASE}/${id}/revertir`, {})
export const enviarBoletoPorCorreo = (id: number, correo: string) => http.post<{ correo: string }>(`${BASE}/${id}/correo`, { correo })
/** PDF del boleto (lleva el Bearer, por eso no es un enlace). */
export const fetchBoletoPdf = (id: number) => blob(`${BASE}/${id}/pdf`)

/** El pasajero se presentó: usa el chequeo de la salida (`/api/abordaje/salidas/{id}/chequeo`, ADR-032). */
export const chequearBoletos = (salidaId: number, seleccion: { si: number[]; no: number[] }) =>
  http.post<{ chequeados: number; cancelados: number }>(`/abordaje/salidas/${salidaId}/chequeo`, seleccion)
