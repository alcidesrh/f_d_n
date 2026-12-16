/**
 * Las acciones de un boleto, en los grupos de la barra de lo elegido de
 * /boletos y del detalle de un asiento en /venta. Qué admite cada una lo dice
 * `disponibilidad` (dominio/boleto/listado.ts).
 */
import type { AccionBoleto } from '#lib/dominio/boleto/listado.ts'

export interface Accion {
  accion: AccionBoleto
  etiqueta: string
  icono: string
  ayuda: string
  peligro?: boolean
}

export const ACCIONES: Accion[][] = [
  [
    { accion: 'consultar', etiqueta: 'Consultar', icono: 'visibility-outline', ayuda: 'Ver todos los datos del boleto' },
    { accion: 'factura', etiqueta: 'Reimprimir', icono: 'print-outline', ayuda: 'Reimprimir el ticket con la factura' },
    { accion: 'pdf', etiqueta: 'PDF', icono: 'picture-as-pdf-outline', ayuda: 'Descargar el boleto en PDF' },
    { accion: 'bitacora', etiqueta: 'Bitácora', icono: 'history', ayuda: 'Quién hizo qué con el boleto' },
  ],
  [
    { accion: 'chat', etiqueta: 'Chat', icono: 'forum-outline', ayuda: 'Enviar el boleto por el chat' },
    { accion: 'correo', etiqueta: 'Correo', icono: 'mail-outline', ayuda: 'Enviar el boleto por correo' },
    { accion: 'chequear', etiqueta: 'Chequear', icono: 'how-to-reg-outline', ayuda: 'El pasajero se presentó a abordar' },
  ],
  [
    { accion: 'reasignar', etiqueta: 'Reasignar', icono: 'swap-horiz', ayuda: 'Cambiar de asiento o de salida' },
    { accion: 'cancelar', etiqueta: 'No viaja', icono: 'person-off-outline', ayuda: 'Libera el asiento; la venta y la factura se conservan' },
    { accion: 'revertir', etiqueta: 'Sí viaja', icono: 'undo', ayuda: 'El cancelado vuelve a emitido si su asiento sigue libre' },
    { accion: 'anular', etiqueta: 'Anular', icono: 'cancel-outline', ayuda: 'Anula el boleto y su factura', peligro: true },
  ],
]
