/** Transporte de la gestión de agencias (`/api/depositos-agencia`): depósitos y saldos. */
import { http } from '#lib/api/http.ts'
import type { DepositoFila, NuevoDeposito, OpcionesDepositos, PaginaDepositos, SaldoAgenciaFila } from '#lib/dominio/agencia/types.ts'

const BASE = '/depositos-agencia'

export const fetchOpcionesDepositos = () => http.get<OpcionesDepositos>(`${BASE}/opciones`)

export const fetchDepositos = (query: string) => http.get<PaginaDepositos>(`${BASE}?${query}`)

export const registrarDeposito = (body: NuevoDeposito) => http.post<DepositoFila>(BASE, body)

export const acreditarDeposito = (id: number) => http.post<DepositoFila>(`${BASE}/${id}/acreditar`, {})

export const rechazarDeposito = (id: number, motivo: string) => http.post<DepositoFila>(`${BASE}/${id}/rechazar`, { motivo })

export const fetchSaldosAgencias = () => http.get<SaldoAgenciaFila[]>(`${BASE}/saldos`)
