/** Contratos de «Transacciones con tarjeta» (`/api/pagos/*`, ADR-075). */
import type { EstadoPago, Importe } from '@/core/pagina-web/types'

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
  tarjeta: string
  monto: number | null
  pagina: number
}
