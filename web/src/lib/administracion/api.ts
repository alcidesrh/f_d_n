/** Cajas de `/administracion`: cada escritura responde la configuración completa. */
import { http, request } from '#lib/api/http.ts'
import type { Administracion, EnlacePayload, SeccionPayload } from '#lib/dominio/administracion/tipos.ts'

const BASE = '/administracion'

export const fetchAdministracion = (configurar = false) =>
  http.get<Administracion>(configurar ? `${BASE}?configurar=1` : BASE)

export const crearSeccion = (p: SeccionPayload) => http.post<Administracion>(`${BASE}/secciones`, p)

export const guardarSeccion = (id: number, p: SeccionPayload) =>
  request<Administracion>(`${BASE}/secciones/${id}`, { method: 'PUT', body: p })

export const eliminarSeccion = (id: number) => http.delete<Administracion>(`${BASE}/secciones/${id}`)

export const crearEnlace = (seccionId: number, p: EnlacePayload) =>
  http.post<Administracion>(`${BASE}/secciones/${seccionId}/enlaces`, p)

export const guardarEnlace = (id: number, p: EnlacePayload) =>
  request<Administracion>(`${BASE}/enlaces/${id}`, { method: 'PUT', body: p })

export const eliminarEnlace = (id: number) => http.delete<Administracion>(`${BASE}/enlaces/${id}`)

export const guardarOrden = (secciones: { id: number; enlaces: number[] }[]) =>
  request<Administracion>(`${BASE}/orden`, { method: 'PUT', body: { secciones } })
