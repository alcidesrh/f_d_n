/** Lo que devuelve `/api/piloto/*` (ADR-085). */

export interface SalidaPiloto {
  id: number
  /** ISO con zona. */
  fecha: string | null
  origen: string | null
  destino: string | null
  bus: string | null
  estado: 'programada' | 'abordando' | 'iniciada' | 'finalizada' | 'cancelada'
  /** Va de copiloto del bus. */
  copiloto: boolean
}

export interface CuentaPiloto {
  id: number
  username: string
  activo: boolean
}

export interface PilotoGestion {
  id: number
  nombre: string
  codigo: string
  cuenta: CuentaPiloto | null
}

export interface EmpresaPilotos {
  id: number
  nombre: string
  /** Puede crear cuentas (`piloto.editar`). */
  editar: boolean
  /** Puede mandar avisos (`piloto.logistica` o `piloto.administracion`). */
  avisar: boolean
  pilotos: PilotoGestion[]
}

/** Para «Reportar afectación»: el bus que conduce (null si no tiene) y las partes del bus que se pueden marcar. */
export interface ParaReportarPiloto {
  bus: { id: number; codigo: string; matricula: string | null } | null
  partes: string[]
}
