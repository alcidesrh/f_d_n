/**
 * Reportes que se pueden adjuntar desde una conversación del chat: se abren
 * con `?chat=` y su botón principal los manda a esa conversación.
 */
export interface ReporteAdjuntable {
  ruta: string
  nombre: string
  icono: string
  capacidad: string
}

export const REPORTES_ADJUNTABLES: readonly ReporteAdjuntable[] = [
  { ruta: '/reporte/cuadre-venta-boletos', nombre: 'Cuadre de venta', icono: 'request-quote-outline', capacidad: 'reporte.ventas' },
  { ruta: '/reporte/detalle-factura-boletos', nombre: 'Detalle de facturas', icono: 'receipt-long-outline', capacidad: 'reporte.ventas' },
  { ruta: '/reporte/cuadre-voucher', nombre: 'Cuadre de voucher', icono: 'confirmation-number-outline', capacidad: 'reporte.ventas' },
]
