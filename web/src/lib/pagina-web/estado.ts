/** El tono de cada estado de una compra en línea (el del pago o, si se completó, el de sus boletos). */
import type { EstadoCompra } from '#lib/dominio/pagina-web/acciones.ts'

export const SEVERIDAD_COMPRA: Record<EstadoCompra, 'success' | 'info' | 'warn' | 'danger' | 'secondary'> = {
  completado: 'success',
  aprobado: 'info',
  autenticacion: 'secondary',
  rechazado: 'danger',
  reembolso_pendiente: 'danger',
  reembolsado: 'warn',
  pospuesta: 'info',
  anulada: 'secondary',
}
