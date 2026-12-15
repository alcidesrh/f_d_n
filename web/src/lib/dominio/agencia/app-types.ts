/** Lo propio de la app de agencias (`/api/agencia-app/*`). Espejo del backend. */

export interface RutaAgencia {
  id: number
  nombre: string
  /** `GUA → FLO`. */
  siglas: string
  origen: { id: number | null; nombre: string | null }
  destino: { id: number | null; nombre: string | null }
}

export interface RutasAgencia {
  /** Las que eligió la agencia; vacío la primera vez. */
  elegidas: number[]
  /** Todas las activas. */
  rutas: RutaAgencia[]
}

export interface VentaAgenciaFila {
  id: number
  creada: string | null
  salida: string | null
  ruta: { id: number | null; siglas: string }
  /** Asientos vivos (sin los anulados, reasignados o cancelados). */
  asientos: number
  anulada: boolean
  usuario: { id: number; username: string } | null
}

export interface VentasAgencia {
  fecha: string
  ventas: VentaAgenciaFila[]
  usuarios: Array<{ id: number; username: string }>
}
