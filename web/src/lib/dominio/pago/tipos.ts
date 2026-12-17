/** Contratos de «Transacciones con tarjeta» (`/api/pagos/*`). */
import type { Importe } from '../venta/types.ts'

/** El estado de una compra en línea. */
export type EstadoPago = 'autenticacion' | 'aprobado' | 'rechazado' | 'completado' | 'reembolsado' | 'reembolso_pendiente'

export type EstadoTransaccion =
  | 'autorizada'
  | 'cobrada'
  | 'rechazada'
  | 'autenticacion'
  | 'anulacion'
  | 'reembolso'
  | 'reverso'
  | 'anulada'
  | 'reembolsada'
  | 'reembolsada_parcial'
  | 'otra'

/** Un paso de la transacción en la pasarela (`ics_auth`, `ics_bill`, `ics_credit`…). */
export interface Aplicacion {
  codigo: string
  nombre: string
  exito: boolean
  motivo: string | null
}

export interface Transaccion {
  id: string
  fecha: string | null
  /** La que mandó el sistema al cobrar: el token de la compra o de la modificación. */
  referencia: string | null
  monto: Importe | null
  estado: EstadoTransaccion
  aplicaciones: Aplicacion[]
  tarjeta: { marca: string | null; ultimos4: string | null }
  autorizacion: string | null
  autenticacion: 'autenticada' | 'intento' | 'sin_autenticar' | null
  eci: string | null
  riesgo: { decision: string | null; puntaje: string | null } | null
  /** Solo en el detalle: anulación, reembolsos y demás transacciones que siguieron. */
  relacionadas: Transaccion[]
}

/** La compra del sistema que hizo el cobro (o la modificación de una). */
export interface CompraDeTransaccion {
  tipo: 'compra' | 'modificacion'
  id: number | null
  modificacion: number | null
  estado: EstadoPago
  comprador: string | null
  monto: Importe
}

export interface TransaccionListada extends Transaccion {
  compra: CompraDeTransaccion | null
}

export interface PaginaTransacciones {
  items: TransaccionListada[]
  total: number
  pagina: number
  porPagina: number
  simulada: boolean
}

export type EstadoReembolso = 'enviado' | 'aprobado' | 'rechazado' | 'incierto'

export interface Reembolso {
  id: number
  tipo: 'anulacion' | 'reembolso'
  estado: EstadoReembolso
  monto: Importe
  motivo: string
  referencia: string | null
  mensaje: string | null
  /** null: lo hizo el sistema (cobro sin venta). */
  usuario: { id: number; nombre: string } | null
  creado: string
  /** Si quedó sin respuesta y ya se resolvió: `usuario` null si la pasarela la mostró; si no, quien la marcó como «no salió». */
  resuelto: { fecha: string; usuario: { id: number; nombre: string } | null; nota: string | null } | null
  /** Solo si sigue sin respuesta: desde cuándo se puede marcar como «no salió». */
  noSalioDesde: string | null
}

export interface VentaDeTransaccion {
  id: number
  codigo: string
  boletos: number
  anulados: number
  total: Importe
}

export interface DetalleTransaccion {
  id: string
  empresa: number
  /** false: la pasarela todavía no la tiene (tarda unos minutos). */
  disponible: boolean
  transaccion: Transaccion | null
  compra: (CompraDeTransaccion & { correo: string | null; mensaje: string | null; ventas: VentaDeTransaccion[] }) | null
  /** Si es una anulación o un reembolso pedido desde el sistema: esa devolución y su cobro. */
  devolucion: (Reembolso & { transaccion: string; compra: number | null }) | null
  reembolsos: Reembolso[]
  /** Solo con `pago.reembolsar` y si es un cobro del sistema. */
  tope: { monto: Importe; motivo: string } | null
  simulada: boolean
}

export interface EmpresaPagos {
  id: number
  nombre: string
  reembolsar: boolean
}

export interface FiltroTransacciones {
  empresa: number | null
  /** `AAAA-MM-DD` */
  desde: string
  hasta: string
  referencia: string
  /** Correo del cliente: exacto, sin comodines. */
  correo: string
  tarjeta: string
  monto: number | null
  pagina: number
}

// Cobros por enlace (`/api/pagos/enlaces/*`, `pago.enlace`).

export type UnidadVigencia = 'minutos' | 'horas' | 'dias' | 'meses'

export interface OpcionesEnlaces {
  empresas: Array<{ id: number; nombre: string }>
  /** Rosita, si está en el alcance; si no, la primera. */
  predeterminada: number | null
  unidades: Array<{ value: UnidadVigencia; label: string }>
}

export type EstadoEnlace = 'vigente' | 'pagado' | 'vencido' | 'anulado'

export type EstadoIntento = 'autenticacion' | 'aprobado' | 'rechazado' | 'reembolsado' | 'reembolso_pendiente'

export interface TitularFactura {
  nit: string
  nombre: string
  correo: string | null
}

export interface EnlaceCobro {
  id: number
  url: string
  estado: EstadoEnlace
  /** El margen tal como se eligió («2 horas»). */
  vigencia: string
  creado: string
  expira: string
  creadoPor: string | null
  anulado: string | null
  anuladoPor: string | null
  factura:
    | (TitularFactura & {
        estado: 'no_aplica' | 'pendiente' | 'certificada'
        error: string | null
        serie: string | null
        numero: string | null
        pdf: string | null
      })
    | null
  /** El pago aprobado o, sin pagar, el último intento. */
  pago: {
    estado: EstadoIntento
    monto: Importe
    concepto: string
    pagador: string
    correo: string
    telefono: string | null
    tarjeta: string
    autorizacion: string | null
    transaccion: string | null
    mensaje: string | null
    fecha: string
  } | null
}

export interface SolicitudEnlace {
  empresa: number
  cantidad: number
  unidad: UnidadVigencia
  /** null = sin factura. */
  factura: TitularFactura | null
}
