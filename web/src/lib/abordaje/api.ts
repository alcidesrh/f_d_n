/** Abordaje (`/api/abordaje/*`, permisos `boleto.chequear`, `salida.abordar`, `salida.iniciar`, `salida.finalizar`; ADR-032). */
import { http } from '#lib/api/http.ts'
import type { Seleccion } from '#lib/dominio/abordaje/chequeo.ts'
import type { DetalleAbordaje, PuedeAbordaje, ResultadoChequeo, ResultadoEscaneo, ResultadoFinal, ResultadoInicio, SalidaAbordaje } from '#lib/dominio/abordaje/types.ts'

const BASE = '/abordaje/salidas'

export const fetchSalidasAbordaje = (silent = false) => http.get<{ items: SalidaAbordaje[]; puede: PuedeAbordaje }>(BASE, { silent })
export const fetchDetalleAbordaje = (id: number, silent = false) => http.get<DetalleAbordaje>(`${BASE}/${id}`, { silent })
export const abordarSalida = (id: number) => http.post<{ salida: SalidaAbordaje }>(`${BASE}/${id}/abordar`, {})
export const chequearBoletos = (id: number, seleccion: Seleccion) => http.post<ResultadoChequeo>(`${BASE}/${id}/chequeo`, seleccion)
/** Chequea como presente lo que dice el código leído (QR del boleto o código de barras de la venta; ADR-063). */
export const escanearBoleto = (id: number, codigo: string) => http.post<ResultadoEscaneo>(`${BASE}/${id}/escaneo`, { codigo })
export const iniciarSalida = (id: number) => http.post<ResultadoInicio>(`${BASE}/${id}/iniciar`, {})
export const finalizarSalida = (id: number) => http.post<ResultadoFinal>(`${BASE}/${id}/finalizar`, {})
