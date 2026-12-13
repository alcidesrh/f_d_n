/** Transporte de la app del piloto y su gestión (`/api/piloto/*`, `/api/pilotos/{id}/cuenta`, ADR-085). */
import { http } from '@/core/http'
import type { CuentaPiloto, EmpresaPilotos, SalidaPiloto } from './tipos'

export const fetchSalidasPiloto = (desde: string, hasta: string, silent = false) =>
  http.get<{ salidas: SalidaPiloto[] }>(`/piloto/salidas?${new URLSearchParams({ desde, hasta })}`, { silent })

export const fetchGestionPilotos = () => http.get<{ empresas: EmpresaPilotos[] }>('/piloto/gestion')

/** `usuarios` null: todos los pilotos con cuenta de la empresa. */
export const avisarPilotos = (empresa: number, usuarios: number[] | null, texto: string) =>
  http.post<{ enviados: number }>('/piloto/avisos', { empresa, usuarios, texto })

export const crearCuentaPiloto = (piloto: number, username: string, password: string) =>
  http.post<CuentaPiloto>(`/pilotos/${piloto}/cuenta`, { username, password })
