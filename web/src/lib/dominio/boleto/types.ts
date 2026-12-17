/** Listado de boletos (`/api/boletos`, el "Boletos" del legado). */
import type { Importe } from '#lib/dominio/venta/types.ts'

export type EstadoBoleto = 'emitido' | 'chequeado' | 'transito' | 'finalizado' | 'anulado' | 'reasignado' | 'cancelado' | 'pospuesto'

/** Documento de la venta (`ListadoBoletos::documento`). */
export type TipoDocumento = 'factura' | 'pendiente' | 'sin_factura' | 'agencia' | 'cortesia' | 'voucher'

/** Por dónde entró la venta (`CanalVenta`): taquilla, agencia o la página web. */
export type CanalVenta = 'estacion' | 'agencia' | 'web'

export type OrdenBoletos = 'id' | 'fecha' | 'numero' | 'ruta' | 'clienteDocumento' | 'clienteBoleto' | 'creada'

export interface ClienteBoleto {
  id: number
  nombre: string
  /** NIT (cliente del documento) o documento de identidad (pasajero). */
  documento: string | null
  email: string | null
}

export interface BoletoFila {
  id: number
  estado: EstadoBoleto
  /** Hora de salida (ISO). */
  fecha: string
  salidaId: number
  salidaEstado: string
  empresa: string | null
  asiento: number
  clase: 'A' | 'B'
  documento: { tipo: TipoDocumento; serie: string | null; numero: number | null }
  /** `legado - nombre` de la ruta. */
  ruta: string
  /** Las puntas de la ruta con el alias de cada estación (`12 - GUA → SEP`). */
  rutaCorta?: string
  /** Las puntas de la ruta con el nombre de cada estación (`Santa Elena, Flores, Peten → Guatemala`). */
  rutaPuntas?: string
  sube: string | null
  baja: string | null
  /** Alias de las estaciones (el nombre si no tiene). */
  subeAlias?: string
  bajaAlias?: string
  clienteDocumento: ClienteBoleto | null
  clienteBoleto: ClienteBoleto | null
  tipoPago: string | null
  precio: Importe | null
  sinCobro: boolean
  canal: CanalVenta
  ventaId: number
  ventaConfirmada: boolean
  reasignadoDe: number | null
  referenciaExterna: string | null
  autorizacion: string | null
  creada: string | null
  /** Nombre completo de quien vendió (o su usuario). */
  usuario: string | null
  username?: string | null
  estacion: string | null
  /** Alias de la estación de venta (o el nombre de la agencia). */
  estacionAlias?: string | null
  /**
   * Lo que el boleto admite ahora según el flujo del backend
   * (`FlujoBoleto::acciones`, ADR-037): null = se puede; si no, el motivo.
   * El permiso de quien mira va aparte (`PuedeBoleto`).
   */
  acciones: Record<AccionTransicion, string | null>
  /** Solo la hora de su salida impide anularlo o reasignarlo: se puede con una autorización (ADR-040). */
  fueraDeHora?: boolean
  /** Lo impide su estado o el de su salida: se puede con una autorización fuera de estado (ADR-058). */
  fueraDeEstado?: boolean
}

/** Las acciones del panel que cambian el estado del boleto (transiciones del workflow `boleto_asiento`). */
export type AccionTransicion = 'chequear' | 'cancelar' | 'revertir' | 'anular' | 'reasignar'

export interface PaginaBoletos {
  items: BoletoFila[]
  /** Hasta el tope del backend (`ListadoBoletos::TOPE_TOTAL`); si hay más, `totalExacto` es false. */
  total: number
  totalExacto?: boolean
  pagina: number
  porPagina: number
  desde: string
  hasta: string
}

export interface DetalleBoleto extends BoletoFila {
  observacion: string | null
  reasignadoA: number | null
  salida: { id: number; fecha: string; estado: string; empresa: string | null; bus: string | null }
  venta: {
    id: number
    canal: string
    estado: string
    estadoFacturacion: string
    errorFacturacion: string | null
    total: Importe | null
    agencia: string | null
    enviarCorreo: boolean
  }
  factura: {
    serie: string | null
    numero: number | null
    uuid: string | null
    certificada: string | null
    receptorNit: string | null
    receptorNombre: string | null
    anulada: string | null
    motivoAnulacion: string | null
    urlPdf: string | null
  } | null
  otros: Array<{ id: number; asiento: number; estado: EstadoBoleto }>
}

export interface PuedeBoleto {
  cancelar: boolean
  anular: boolean
  reasignar: boolean
  chequear: boolean
}

export interface OpcionesBoletos {
  desde: string
  hasta: string
  maxDias: number
  porPagina: number[]
  estaciones: Array<{ id: number; nombre: string; departamento: string | null }>
  empresas: Array<{ id: number; nombre: string }>
  puede: PuedeBoleto
}

/** Lo que el diálogo de cancelar muestra del boleto: lo que tienen el listado y el croquis. */
export interface BoletoACancelar {
  id: number
  asiento: number
  precio?: { texto: string } | null
  sube?: string | null
  baja?: string | null
  /** Hora de salida (ISO), si se conoce. */
  fecha?: string | null
  clienteBoleto?: { nombre: string } | null
}
