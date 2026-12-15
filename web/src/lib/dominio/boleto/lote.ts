/**
 * Una acción del listado sobre varios boletos, en cola (Cancelar, Revertir,
 * Chequear, Correo): qué se procesa, uno tras otro, y el resumen al terminar.
 * Por correo va uno por venta (el PDF ya trae todos sus boletos), a la
 * dirección del pasajero o del cliente del documento. Funciones puras.
 */
import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
import type { BoletoFila } from '#lib/dominio/boleto/types.ts'

export type AccionLote = 'cancelar' | 'revertir' | 'chequear' | 'correo'

export const ACCIONES_LOTE: readonly AccionLote[] = ['cancelar', 'revertir', 'chequear', 'correo']

export interface ItemLote {
  clave: string
  /** Un boleto; por correo, los de una misma venta. */
  boletos: BoletoFila[]
  titulo: string
  detalle: string
  /** Por correo, a dónde se envía (vacío: no se envía). */
  correo: string
}

const viaje = (b: BoletoFila) => [b.sube && b.baja ? `${b.sube} → ${b.baja}` : null, b.fecha ? `${fecha(b.fecha)} ${hora(b.fecha)}` : null, b.clienteBoleto?.nombre ?? null].filter(Boolean).join(' · ')

/** Lo que se procesa, en el orden de la selección: un boleto por línea o, por correo, una venta por línea. */
export function itemsDeLote(accion: AccionLote, boletos: readonly BoletoFila[]): ItemLote[] {
  if (accion !== 'correo') return boletos.map((b) => ({ clave: String(b.id), boletos: [b], titulo: `Boleto ${b.id} · asiento ${b.asiento}`, detalle: viaje(b), correo: '' }))
  const porVenta = new Map<number, BoletoFila[]>()
  for (const b of boletos) porVenta.set(b.ventaId, [...(porVenta.get(b.ventaId) ?? []), b])
  return [...porVenta].map(([venta, grupo]) => ({
    clave: `venta-${venta}`,
    boletos: grupo,
    titulo: `Venta ${venta} · ${grupo.length === 1 ? `boleto ${grupo[0]!.id}` : `boletos ${grupo.map((b) => b.id).join(', ')}`}`,
    detalle: viaje(grupo[0]!),
    correo: grupo.map((b) => b.clienteBoleto?.email || b.clienteDocumento?.email || '').find(Boolean) ?? '',
  }))
}

const HECHO: Record<AccionLote, [string, string]> = {
  cancelar: ['boleto cancelado', 'boletos cancelados'],
  revertir: ['boleto revertido', 'boletos revertidos'],
  chequear: ['boleto chequeado', 'boletos chequeados'],
  correo: ['correo enviado', 'correos enviados'],
}

/** «3 boletos cancelados; 1 no se pudo»: lo hecho y lo que falló al terminar la cola. */
export function resumenLote(accion: AccionLote, hechos: number, fallidos: number): string {
  const [uno, varios] = HECHO[accion]
  const hecho = hechos ? `${hechos} ${hechos === 1 ? uno : varios}` : `Ningún ${uno}`
  return fallidos ? `${hecho}; ${fallidos === 1 ? '1 no se pudo' : `${fallidos} no se pudieron`}` : hecho
}
