/**
 * Transporte del mapa de tarifas: leer (`/api/gestion-tarifas/*`, permiso
 * `salida.ver`) y crear, cambiar o borrar (`/api/boleto_tarifas`, `tarifa.editar`
 * y `tarifa.eliminar`; cuerpos en `edicion.ts`).
 */
import { http } from '@/core/http'
import type { RutaTarifasMapa } from './mapa'

export const fetchTarifasDeRuta = (rutaId: number) =>
  http.get<RutaTarifasMapa>(`/gestion-tarifas/ruta/${rutaId}`)

export const fetchTarifasDeTrayecto = (origenId: number, destinoId: number) =>
  http.get<RutaTarifasMapa>(`/gestion-tarifas/trayecto/${origenId}/${destinoId}`)

export const crearTarifa = (cuerpo: Record<string, unknown>) =>
  http.post<{ id: number }>('/boleto_tarifas', cuerpo, { headers: { 'Content-Type': 'application/ld+json' } })

export const cambiarTarifa = (id: number, cambio: Record<string, unknown>) =>
  http.patch(`/boleto_tarifas/${id}`, cambio)

export const borrarTarifa = (id: number) => http.delete(`/boleto_tarifas/${id}`)

export const fetchTarifasDeEnclave = (enclaveId: number) =>
  http.get<RutaTarifasMapa>(`/gestion-tarifas/enclave/${enclaveId}`)
