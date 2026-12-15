/** Contratos de los reportes (`/api/reportes/*` y `/api/reportes/encomiendas/*`). Los importes van en centavos. */

export interface Opcion {
  id: number
  nombre: string
}

export type Estacion = Opcion & { departamento: string | null }

export interface Moneda {
  id: number
  sigla: string
  nombre: string
}

/** Estación y empresa fijas del usuario; con valor, no puede elegir otra. */
export interface Alcance {
  estacion: number | null
  empresa: number | null
}

export interface OpcionesReporte {
  /** Hoy en el servidor (`AAAA-MM-DD`). */
  hoy: string
  estaciones: Estacion[]
  empresas: Opcion[]
  monedas: Moneda[]
  alcance: Alcance
}

export interface OpcionesReporteEncomienda {
  hoy: string
  estaciones: Estacion[]
  /** Todas las estaciones (origen y destino libres). */
  enclaves: Estacion[]
  empresas: Opcion[]
  alcance: Alcance
  /** Puede ver los reportes de caja. */
  caja: boolean
}

export interface ResumenCuadre {
  moneda: string
  ventas: number
  boletos: number
  recibido: number
  anulado: number
  facturado: number
  usuarios: number
  salidas: number
  prepagados: number
  tarjetas: number
  anulados: number
}

export interface TotalMoneda {
  moneda: string
  cantidad: number
  total: number
}

export interface ResumenDetalle {
  cantidad: number
  totales: TotalMoneda[]
  conTarjeta: number
  sinFactura: number
}

export interface ResumenVoucher {
  cantidad: number
  dias: number
  totales: TotalMoneda[]
}

export type ResumenEncomienda = Record<string, unknown>

export type FormatoReporte = 'pdf' | 'xlsx'

/** Una cifra de la vista previa. */
export interface Cifra {
  etiqueta: string
  valor: string | number
  /** La que importa: va grande. */
  destacada?: boolean
  /** Algo que revisar antes de cerrar (anuladas, pendientes). */
  alerta?: boolean
}
