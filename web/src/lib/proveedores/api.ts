/** Transporte de `/api/configuracion-proveedores/*` (capacidad `config.proveedores`). */
import { http } from '#lib/api/http.ts'
import type { CambiosCorreo, CambiosCybersource, CambiosForcon, ConfiguracionCorreo, ConfiguracionCybersource, ConfiguracionForcon, DatosEstablecimiento } from './tipos.ts'

const BASE = '/configuracion-proveedores'

export const URL_PRUEBAS_FORCON = 'https://pruebasfel.eforcon.com'
export const URLS_CYBERSOURCE = { pruebas: 'https://apitest.cybersource.com', produccion: 'https://api.cybersource.com' } as const

export const fetchForcon = () => http.get<ConfiguracionForcon>(`${BASE}/forcon`)
export const guardarForcon = (datos: CambiosForcon) => http.put<ConfiguracionForcon>(`${BASE}/forcon`, datos)
export const probarForcon = (nit: string, establecimiento: number) => http.post<DatosEstablecimiento>(`${BASE}/forcon/probar`, { nit, establecimiento })

export const fetchCybersource = () => http.get<ConfiguracionCybersource>(`${BASE}/cybersource`)
export const guardarCybersource = (datos: CambiosCybersource) => http.put<ConfiguracionCybersource>(`${BASE}/cybersource`, datos)

export const fetchConfigCorreo = () => http.get<ConfiguracionCorreo>(`${BASE}/correo`)
export const guardarConfigCorreo = (datos: CambiosCorreo) => http.put<ConfiguracionCorreo>(`${BASE}/correo`, datos)
export const probarConfigCorreo = (dominio: string, para: string) => http.post<{ ok: true }>(`${BASE}/correo/probar`, { dominio, para })
