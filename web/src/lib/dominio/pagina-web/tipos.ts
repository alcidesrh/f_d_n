/** Contratos del dashboard de la página web (`/api/pagina/*`, ADR-023). */

export interface Importe {
  centavos: number
  moneda: string
  texto: string
}

export type EstadoPago = 'autenticacion' | 'aprobado' | 'rechazado' | 'completado' | 'reembolsado' | 'reembolso_pendiente'
export type EstadoFacturacion = 'certificada' | 'pendiente' | 'no_aplica' | 'anulada'
export type EstadoBoletoCompra = 'emitido' | 'chequeado' | 'transito' | 'finalizado' | 'anulado' | 'cancelado' | 'pospuesto'

/** Boleto vigente de un viaje (sin los reasignados: su reemplazo está en la misma venta). */
export interface BoletoCompra {
  id: number
  estado: EstadoBoletoCompra
  asiento: number
  salidaId: number
  salida: string
  /**
   * Lo que admite ahora según el flujo del boleto en el backend (ADR-037):
   * null = se puede; si no, el motivo. El permiso va aparte.
   */
  acciones: Record<TransicionCompra, string | null>
}

/** Las acciones de la compra que son transiciones de sus boletos. */
export type TransicionCompra = 'anular' | 'reasignar' | 'posponer'

export interface VentaCompra {
  id: number
  codigo: string
  salidaId: number
  salida: string
  origen: string
  destino: string
  empresa: string | null
  asientos: string
  cantidad: number
  total: Importe
  facturacion: EstadoFacturacion
  errorFacturacion: string | null
  factura: { serie: string; numero: number; uuid: string; urlPdf: string | null; anulada: boolean } | null
  /** Último envío del boleto por correo (null: nunca, o antes de registrarse). */
  correoEnviado: string | null
  boletos: BoletoCompra[]
}

export interface CompraWeb {
  id: number
  token: string
  estado: EstadoPago
  creado: string
  actualizado: string
  monto: Importe
  recargoPorciento: string
  viajes: number
  tarjeta: { marca: string | null; ultimos4: string | null }
  autorizacion: string | null
  referencia: string | null
  mensaje: string | null
  empresa: { id: number; nombre: string } | null
  /**
   * `nombre`: nombre y apellido juntos; `nombres` y `apellido` por separado (para editarlos).
   * `nombreFactura`: a nombre de quién sale la factura si no es el comprador (con NIT, la razón social de la SAT).
   */
  comprador: { nombre: string; nombres: string; apellido: string | null; email: string | null; telefono: string | null; nit: string; nombreFactura: string | null }
  ventas: VentaCompra[]
}

export interface ResumenCompras {
  compras: number
  /** De las filtradas, las completadas: lo cobrado, los promedios y el recargo son de estas. */
  completadas: number
  idaVuelta: number
  asientos: number
  /** Suma de todo lo filtrado (cualquier estado). */
  monto: Importe
  cobrado: Importe
  recargo: Importe
  promedioCompra: Importe
  promedioAsiento: Importe
  porEstado: Array<{ estado: EstadoPago; compras: number; monto: Importe }>
  porEmpresa: Array<{ empresa: string; compras: number; monto: Importe }>
}

export interface PaginaCompras {
  items: CompraWeb[]
  total: number
  pagina: number
  porPagina: number
  resumen: ResumenCompras
}

/** Respuesta de una acción sobre una compra: su resultado y la fila refrescada. */
export interface AccionCompra<R = null> {
  resultado: R
  compra: CompraWeb | null
}

export interface DatosComprador {
  nombre: string
  apellido: string | null
  email: string
  telefono: string | null
  nit: string
  /** Vacío: a nombre del comprador. Con otro NIT se reemplaza por la razón social de la SAT. */
  nombreFactura: string | null
}

export type FacturaReemitida = Array<{ venta: number; factura: { serie: string | null; numero: number | null } | null; error: string | null }>

export interface ConfiguracionPagina {
  recargoPorciento: string
  ventaEnLinea: boolean
  cierreMinutos: number
  /** Quetzales por dólar para el cliente que paga en dólares (p. ej. "7.0000"). */
  tasaDolar: string
  /** Encendido, transportesfuentedelnorte.com lleva a la página de mantenimiento. */
  mantenimiento: boolean
  /** Lo que el cliente puede cambiar de su compra desde «Mis compras» de la página. */
  modificaciones: ModificacionesPagina
  actualizadaEn: string | null
  actualizadaPor: string | null
  limites: {
    recargoMaximo: number
    cierreMinimo: number
    cierreMaximo: number
    modificacionesMaximo: number
    modificacionMinutosMaximo: number
    penalizacionMaxima: number
    tasaDolarMinima: number
    tasaDolarMaxima: number
  }
}

export interface ModificacionesPagina {
  /** Veces que se puede cambiar un mismo asiento; 0 = el cliente no modifica. */
  porAsiento: number
  /** Minutos antes de la salida hasta los que se puede modificar. */
  minutos: number
  /** Quetzales, con dos decimales; "0.00" = sin penalización. */
  penalizacion: string
  /** Por cada asiento cambiado (si no, una vez por modificación). */
  penalizacionPorAsiento: boolean
  /** Minutos antes de la salida hasta los que el cliente pospone su viaje. */
  posponerMinutos: number
}

export interface MensajeContacto {
  id: number
  nombre: string
  email: string
  telefono: string | null
  mensaje: string
  idioma: string
  creado: string
  leido: boolean
}

export interface Opcion {
  id: number
  nombre: string
}
