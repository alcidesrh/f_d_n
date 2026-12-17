/**
 * Traslado de boletos (ADR-079): cambiar el bus de una salida con sus
 * boletos o pasar pasajeros a otra salida (`/api/gestion-salidas/{id}/traslado`).
 */
import type { ElementoCroquis } from '#lib/dominio/croquis/types.ts'
import type { BusOpcion, EstadoSalida, Opcion, SalidaRef } from '#lib/dominio/salida/types.ts'

export type ModoTraslado = 'bus' | 'salida'

/** Izquierda: la salida de la que salen los boletos. Derecha: el bus nuevo o la otra salida. */
export type Lado = 'origen' | 'destino'

/** Tramo `[sube, baja)` en el orden de las paradas de una salida. */
export type TramoTraslado = [number, number]

export interface BoletoTraslado {
  id: number
  /** Salida en la que está ahora (en la base). */
  salida: number
  /** Asiento en el que está ahora (en la base). */
  asiento: number
  numero: number
  pasajero: string
  documento: string | null
  /** «Origen → Destino» */
  trayecto: string
  estado: string
  canal: string
  venta: number
  /** También está en el sistema anterior (ADR-042). */
  legado: boolean
  /** Tramo en cada salida del traslado (por id); null si no viaja en ella. */
  tramos: Record<string, TramoTraslado | null>
}

export interface ReservaTraslado {
  asiento: number
  sube: number
  baja: number
}

export interface LadoTraslado {
  /** La salida de este lado; null en el bus nuevo de un cambio de bus. */
  salida: (SalidaRef & { estado: EstadoSalida }) | null
  /** Salida a la que pertenecen los asientos de este lado (en el cambio de bus, la misma en los dos). */
  salidaId: number
  /** Empresa de la salida (la que factura sus ventas). */
  empresa: Opcion | null
  bus: BusOpcion
  croquis: ElementoCroquis[]
  boletos: BoletoTraslado[]
  /** Reservas web vigentes: ocupan su asiento y no se mueven. */
  reservas: ReservaTraslado[]
}

export interface VistaTraslado {
  modo: ModoTraslado
  origen: LadoTraslado
  destino: LadoTraslado
  /** Cambio de bus: la salida con la que el bus nuevo choca a esa hora. */
  choque: SalidaRef | null
  /** La sincronización con el legado está encendida. */
  sincronizacion: boolean
}

export interface SalidaCandidata extends SalidaRef {
  estado: EstadoSalida
  empresa: Opcion | null
  /** De otra empresa que la origen: lo que pase lleva su venta entera y se factura de nuevo. */
  otraEmpresa: boolean
  /** Boletos de la origen que también viajan en esta (su trayecto es un par de sus paradas). */
  compatibles: number
  vendidos: number
  capacidad: number
}

export interface MovimientoTraslado {
  boleto: number
  asiento: number
  salida: number
}

export interface PedidoTraslado {
  bus?: number
  salida?: number
  movimientos: MovimientoTraslado[]
}

export interface ResultadoTraslado {
  /** Identificador del traslado: con él se pide el informe. */
  traslado: string
  movidos: number
  salidas: number[]
  /** Facturas nuevas de las ventas que pasaron a otra empresa (`error` si quedó por certificar). */
  facturas: Array<{
    venta: number
    factura: { serie: string | null; numero: number | null } | null
    error: string | null
  }>
}

/** Filtros del buscador de salidas a las que se pasan pasajeros. */
export interface FiltroCandidatas {
  empresa?: number | null
  ruta?: number | null
  /** `YYYY-MM-DD`; sin ella, cerca de la fecha de la salida. */
  fecha?: string | null
}
