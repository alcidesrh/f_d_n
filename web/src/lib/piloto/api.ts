/** La app del piloto y su gestión (`/api/piloto/*`, `/api/pilotos/{id}/cuenta`). */
import { http } from '#lib/api/http.ts'
import type { CuentaPiloto, EmpresaPilotos, ParaReportarPiloto, SalidaPiloto } from '#lib/dominio/piloto/tipos.ts'

export const fetchSalidasPiloto = (desde: string, hasta: string, silent = false) =>
  http.get<{ salidas: SalidaPiloto[] }>(`/piloto/salidas?${new URLSearchParams({ desde, hasta })}`, { silent })

export const fetchGestionPilotos = () => http.get<{ empresas: EmpresaPilotos[] }>('/piloto/gestion')

/** `usuarios` null: todos los pilotos con cuenta de la empresa. */
export const avisarPilotos = (empresa: number, usuarios: number[] | null, texto: string) =>
  http.post<{ enviados: number }>('/piloto/avisos', { empresa, usuarios, texto })

export const crearCuentaPiloto = (piloto: number, username: string, password: string) =>
  http.post<CuentaPiloto>(`/pilotos/${piloto}/cuenta`, { username, password })

export const fetchParaReportarPiloto = () => http.get<ParaReportarPiloto>('/piloto/afectaciones/para-reportar')

export const reportarAfectacionPiloto = (cuerpo: { tipo: string | null; partes: string[]; descripcion: string; urgencia: string | null }) =>
  http.post<{ id: number }>('/piloto/afectaciones', cuerpo)
