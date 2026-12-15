/** Transporte de `/api/bitacora-diaria/*` (capacidades `bitacora.usuarios` y `bitacora.configurar`). */
import { http } from '#lib/api/http.ts'
import type { CambiosBitacora, ConfiguracionBitacora, DiaBitacora, DiaDeUsuario, UsuarioBuscado } from '#lib/dominio/bitacora-diaria/tipos.ts'

const BASE = '/bitacora-diaria'

export const fetchDia = (fecha: string) => http.get<DiaBitacora>(`${BASE}/dia?fecha=${encodeURIComponent(fecha)}`)
export const fetchDiaDeUsuario = (usuario: number, fecha: string) => http.get<DiaDeUsuario>(`${BASE}/dia/${usuario}?fecha=${encodeURIComponent(fecha)}`)
export const fetchConfiguracionBitacora = () => http.get<ConfiguracionBitacora>(`${BASE}/configuracion`)
export const guardarConfiguracionBitacora = (cambios: CambiosBitacora) => http.put<ConfiguracionBitacora>(`${BASE}/configuracion`, cambios)
export const buscarUsuarios = (q: string) => http.get<UsuarioBuscado[]>(`${BASE}/usuarios?q=${encodeURIComponent(q)}`, { silent: true })
