/** Contrato del tablero de gestión (`GET /api/tablero`, permiso `reporte.ventas`). Importes en centavos. */

export type DiasTablero = 1 | 7 | 30 | 90

export interface Comparado<T = number | null> {
  actual: T
  anterior: T
}

export interface Kpis {
  ingresos: Comparado<number>
  boletos: Comparado<number>
  ticketPromedio: Comparado
  ocupacion: Comparado
  ingresoPorSalida: Comparado
  salidas: Comparado<number>
  salidasCanceladas: Comparado<number>
  anulados: Comparado<number>
  montoAnulado: Comparado<number>
  tasaAnulacion: Comparado
  tasaNoPresentados: Comparado
  cortesias: Comparado<number>
  valorCortesias: Comparado<number>
}

export type Canal = 'estacion' | 'agencia' | 'web'

/** Estado de un boleto (`BoletoAsiento.estado`) en las salidas de hoy, sin la página web. */
export type EstadoBoleto = 'emitido' | 'chequeado' | 'transito' | 'finalizado' | 'anulado' | 'reasignado' | 'cancelado'

/** Estados de los que "Operación de hoy" muestra quién más los hizo. */
export type EstadoRanking = 'anulado' | 'reasignado' | 'cancelado'

export interface UsuarioBoletos {
  id: number
  nombre: string
  usuario: string
  boletos: number
}

export interface BoletosHoy {
  total: number
  estados: Record<EstadoBoleto, number>
  porEstado: Record<EstadoRanking, UsuarioBoletos[]>
}

export interface OperacionHoy {
  total: number
  boletos: BoletosHoy
  asientosVendidos: number
  ocupacion: number | null
}

export interface RutaTablero {
  id: number
  nombre: string
  salidas: number
  boletos: number
  ingresos: number
  ingresoPorSalida: number
  ocupacion: number | null
  ocupacionAnterior: number | null
  senal: 'saturada' | 'baja' | null
}

export interface CeldaDemanda {
  /** 1 = lunes … 7 = domingo. */
  dia: number
  hora: number
  salidas: number
  ocupacion: number | null
  boletos: number
}

export interface DiaAnticipado {
  dia: string
  salidas: number
  asientos: number
  boletos: number
  ocupacion: number | null
  semanaAnterior: number | null
}

export interface AgenciaCobertura {
  id: number
  nombre: string
  saldo: number
  moneda: string
  ventaDiaria: number
  /** Días de venta que cubre el saldo; null si no vendió en la semana. */
  cobertura: number | null
}

export interface BusTarjeta {
  id: number
  codigo: string
  vence: string
}

export interface Flota {
  buses: number
  enServicio: number
  vencidas: BusTarjeta[]
  porVencer: BusTarjeta[]
}

export type NivelAlerta = 'critico' | 'alerta' | 'aviso'

export interface Alerta {
  nivel: NivelAlerta
  codigo: string
  titulo: string
  detalle: string
  /** Ruta del frontend donde se resuelve. */
  destino: string | null
}

export interface Tablero {
  /** `elegidas`: las que se suman; null = todas. `empresa`: la única, si es una. */
  alcance: { empresa: number | null; elegidas: number[] | null; fija: boolean }
  empresas: { id: number; nombre: string }[]
  moneda: string
  generado: string
  periodo: {
    dias: DiasTablero
    desde: string
    hasta: string
    anteriorDesde: string
    anteriorHasta: string
  }
  kpis: Kpis
  operacionHoy: OperacionHoy
  rutas: RutaTablero[]
  demanda: { desde: string; celdas: CeldaDemanda[] }
  anticipada: DiaAnticipado[]
  agencias: AgenciaCobertura[]
  flota: Flota
  alertas: Alerta[]
}

/** Reparto de lo vendido de la portada (`GET /api/tablero/distribucion`). Importes en centavos. */
export type TipoBoleto = 'cobrado' | 'anulado' | 'reasignado' | 'cortesia' | 'cancelado' | 'voucher'

export interface Vendido {
  monto: number
  boletos: number
}

export interface DistribucionVentas {
  /** Las pedidas; vacío = todas las del alcance. */
  elegidas: number[]
  empresas: { id: number; nombre: string }[]
  moneda: string
  generado: string
  desde: string
  hasta: string
  /** Lo vendido: cobrados y no presentados (ni anulados, ni reasignados, ni cortesías, ni vouchers). */
  total: Vendido
  /** En orden fijo: estación, agencia, web. */
  canales: (Vendido & { canal: Canal })[]
  /** Cada estación por su sigla, y la página y las agencias como dos puntos más; de mayor a menor. */
  estaciones: (Vendido & { clave: string; canal: Canal; sigla: string; nombre: string })[]
  /** De mayor a menor. */
  usuarios: (Vendido & { clave: string; usuario: string; nombre: string })[]
  /** Cada boleto en un solo tipo (`DistribucionVentas::tipo()`); `monto` es su precio, se cobre o no. */
  tipos: (Vendido & { tipo: TipoBoleto })[]
}
