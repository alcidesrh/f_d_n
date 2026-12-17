/** Transporte de la app de agencias (`/api/agencia-app/*`). La venta sigue en `#lib/venta/api.ts`. */
import { http, request } from '#lib/api/http.ts'
import type { RutasAgencia, VentasAgencia } from '#lib/dominio/agencia/app-types.ts'

const BASE = '/agencia-app'

export const fetchRutasAgencia = () => http.get<RutasAgencia>(`${BASE}/rutas`)

export const elegirRutasAgencia = (rutas: number[]) => request<{ elegidas: number[] }>(`${BASE}/rutas`, { method: 'PUT', body: { rutas } })

export function fetchVentasAgencia(filtros: { fecha: string; ruta?: number | null; usuario?: number | null }) {
  const q = new URLSearchParams({ fecha: filtros.fecha })
  if (filtros.ruta) q.set('ruta', String(filtros.ruta))
  if (filtros.usuario) q.set('usuario', String(filtros.usuario))
  return http.get<VentasAgencia>(`${BASE}/ventas?${q}`)
}

/** Manda el boleto de `venta` (y de `otras`, en el mismo correo) a `correo`. */
export const enviarBoletoAgencia = (venta: number, correo: string, otras: number[] = []) => http.post<{ correo: string }>(`${BASE}/ventas/${venta}/correo`, { correo, otras })
