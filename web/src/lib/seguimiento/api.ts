/** Seguimiento de buses (`/api/seguimiento/*`, permiso `salida.ver`). */
import { http } from '#lib/api/http.ts'
import type { Llegadas } from '#lib/dominio/seguimiento/llegadas.ts'
import type { RespuestaSeguimiento, RespuestaTrayectorias, Trayectoria, TrayectoriaDeTelefono } from '#lib/dominio/seguimiento/types.ts'

export const fetchBusesEnRecorrido = (silent = false) => http.get<RespuestaSeguimiento>('/seguimiento/buses', { silent })
export const fetchTrayectorias = (fecha: string) => http.get<RespuestaTrayectorias>(`/seguimiento/trayectorias?fecha=${encodeURIComponent(fecha)}`)
export const fetchTrayectoria = (salidaId: number) => http.get<Trayectoria>(`/seguimiento/salidas/${salidaId}/trayectoria`)
export const fetchLlegadas = (salidaId: number, silent = false) => http.get<Llegadas>(`/seguimiento/salidas/${salidaId}/llegadas`, { silent })
export const fetchTrayectoriaDeTelefono = (dispositivo: string, desde: number) =>
  http.get<TrayectoriaDeTelefono>(`/seguimiento/telefonos/trayectoria?dispositivo=${encodeURIComponent(dispositivo)}&desde=${desde}`)
export const borrarTrayectoria = (salidaId: number) => http.delete<{ borradas: number }>(`/seguimiento/salidas/${salidaId}/trayectoria`)
export const borrarTrayectoriaDeTelefono = (dispositivo: string, desde: number) =>
  http.delete<{ borradas: number }>(`/seguimiento/telefonos/trayectoria?dispositivo=${encodeURIComponent(dispositivo)}&desde=${desde}`)
