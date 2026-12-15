import { agruparParaTicket } from '#lib/dominio/venta/reasignacion.ts'
import { imprimirTicket } from '#lib/impresion/ticket.ts'
import { fetchBoletos, fetchComprobante } from '#lib/venta/api.ts'

/** Reimprime el ticket de boletos ya vendidos: uno por venta y viaje. Devuelve cuántos tickets salieron. */
export async function reimprimirBoletos(ids: number[]): Promise<number> {
  const grupos = agruparParaTicket(await fetchBoletos(ids))
  for (const g of grupos) await imprimirTicket(await fetchComprobante(g.venta, g.boletos))
  return grupos.length
}
