/**
 * Reglas puras de la venta en la app de agencias (ADR-086): qué salidas se
 * muestran, en qué orden y con qué estado, y cuáles sirven de regreso.
 */
import type { Importe, RutaVenta, SalidaResumen } from '@/core/venta/types'

/** Lo que la fila de una salida le dice al vendedor. */
export type EstadoFila = 'disponible' | 'llena' | 'salio' | 'sin-tarifa'

/** Sigla de una estación: su alias (GUA) o, sin él, las tres primeras letras del nombre. */
export function sigla(estacion: { alias: string | null; nombre: string | null } | null | undefined): string {
  const alias = estacion?.alias?.trim()
  if (alias) return alias.toUpperCase()
  const nombre = estacion?.nombre?.trim()
  return nombre ? nombre.slice(0, 3).toUpperCase() : '?'
}

/** `GUA → FLO`. */
export const siglasRuta = (ruta: Pick<RutaVenta, 'origen' | 'destino'>) => `${sigla(ruta.origen)} → ${sigla(ruta.destino)}`

/** `Guatemala → Flores`; la sigla solo si a una estación le falta el nombre. */
export const nombreRuta = (ruta: Pick<RutaVenta, 'origen' | 'destino'>) =>
  `${ruta.origen?.nombre?.trim() || sigla(ruta.origen)} → ${ruta.destino?.nombre?.trim() || sigla(ruta.destino)}`

/** Hora de subida del pasajero: la del origen del viaje, o la de salida del bus. */
export const horaDeSalida = (s: SalidaResumen): string => s.viaje?.sube.hora ?? s.salida

/**
 * Las salidas que la agencia puede vender: de sus rutas (o de una sola,
 * `ruta`), sin las canceladas, terminadas ni con la venta pausada, por hora.
 */
export function salidasDeLaAgencia(salidas: readonly SalidaResumen[], rutas: readonly number[], ruta: number | null = null): SalidaResumen[] {
  const permitidas = new Set(ruta ? [ruta] : rutas)
  return salidas
    .filter((s) => permitidas.has(s.ruta.id) && s.estado !== 'cancelada' && s.estado !== 'finalizada' && !s.ventaPausada)
    .sort((a, b) => Date.parse(horaDeSalida(a)) - Date.parse(horaDeSalida(b)))
}

/** Salidas que hacen el viaje inverso al de `ida` (su destino es el origen de la ida), por hora. */
export function salidasDeRegreso(salidas: readonly SalidaResumen[], ida: Pick<RutaVenta, 'origen' | 'destino'>): SalidaResumen[] {
  return salidas
    .filter((s) => s.ruta.origen.id === ida.destino.id && s.ruta.destino.id === ida.origen.id && s.estado !== 'cancelada' && s.estado !== 'finalizada' && !s.ventaPausada)
    .sort((a, b) => Date.parse(horaDeSalida(a)) - Date.parse(horaDeSalida(b)))
}

/** Asientos libres; null si no se sabe. */
export function libres(s: Pick<SalidaResumen, 'vendidos' | 'capacidad'>): number | null {
  return s.capacidad == null ? null : Math.max(0, s.capacidad - (s.vendidos ?? 0))
}

/** El precio más bajo del viaje (la clase más barata con tarifa); null si no tiene tarifa. */
export function precioDesde(s: Pick<SalidaResumen, 'precios'>): Importe | null {
  const precios = (s.precios ?? []).map((p) => p.precio).filter((p): p is Importe => p !== null)
  return precios.reduce<Importe | null>((min, p) => (min === null || p.centavos < min.centavos ? p : min), null)
}

export function estadoFila(s: SalidaResumen, ahora: number = Date.now()): EstadoFila {
  if (s.estado === 'iniciada' || s.estado === 'finalizada' || Date.parse(horaDeSalida(s)) < ahora) return 'salio'
  if (libres(s) === 0) return 'llena'
  if (s.precios !== undefined && precioDesde(s) === null) return 'sin-tarifa'
  return 'disponible'
}

/** Se puede elegir para vender. */
export const vendible = (s: SalidaResumen, ahora: number = Date.now()) => estadoFila(s, ahora) === 'disponible'

/** Correo válido para «Enviar boleto a» (vacío = no se envía). */
export function correoValido(correo: string): boolean {
  const c = correo.trim()
  return c === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)
}
