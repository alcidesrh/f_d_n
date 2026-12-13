/** Transporte de la app de agencias (`/api/agencia-app/*`, ADR-086). La venta sigue en `core/venta/api`. */
import { http, request } from '@/core/http'
import type { RutasAgencia, VentasAgencia } from './appTypes'

const BASE = '/agencia-app'

export const fetchRutasAgencia = () => http.get<RutasAgencia>(`${BASE}/rutas`)

export const elegirRutasAgencia = (rutas: number[]) =>
  request<{ elegidas: number[] }>(`${BASE}/rutas`, { method: 'PUT', body: { rutas } })

export function fetchVentasAgencia(filtros: { fecha: string; ruta?: number | null; usuario?: number | null }) {
  const q = new URLSearchParams({ fecha: filtros.fecha })
  if (filtros.ruta) q.set('ruta', String(filtros.ruta))
  if (filtros.usuario) q.set('usuario', String(filtros.usuario))
  return http.get<VentasAgencia>(`${BASE}/ventas?${q}`)
}

/** Manda el boleto de `venta` (y de `otras`, en el mismo correo) a `correo`. */
export const enviarBoletoAgencia = (venta: number, correo: string, otras: number[] = []) =>
  http.post<{ correo: string }>(`${BASE}/ventas/${venta}/correo`, { correo, otras })
