/** Reglas puras de «Transacciones con tarjeta»: etiquetas, filtro, monto a devolver y devoluciones sin respuesta. */
import type { EstadoPago, EstadoReembolso, EstadoTransaccion, FiltroTransacciones, Reembolso, Transaccion } from './tipos.ts'

type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'

/** Como el Business Center: hasta 180 días (Cybersource tarda unos 10 s por página en el rango completo). */
export const MAXIMO_DIAS = 180

/** Un correo que la pasarela pueda buscar: exacto, sin espacios, comillas ni comodines. */
const CORREO = /^[^\s"\\*@]+@[^\s"\\*@]+\.[^\s"\\*@]+$/

export const ESTADOS: Record<EstadoTransaccion, { etiqueta: string; severidad: Severidad }> = {
  cobrada: { etiqueta: 'Cobrada', severidad: 'success' },
  autorizada: { etiqueta: 'Autorizada', severidad: 'info' },
  rechazada: { etiqueta: 'Rechazada', severidad: 'danger' },
  autenticacion: { etiqueta: '3-D Secure', severidad: 'secondary' },
  anulacion: { etiqueta: 'Anulación', severidad: 'warn' },
  reembolso: { etiqueta: 'Reembolso', severidad: 'warn' },
  reverso: { etiqueta: 'Reverso', severidad: 'warn' },
  anulada: { etiqueta: 'Anulada', severidad: 'secondary' },
  reembolsada: { etiqueta: 'Reembolsada', severidad: 'secondary' },
  reembolsada_parcial: { etiqueta: 'Reembolsada en parte', severidad: 'warn' },
  otra: { etiqueta: 'Otra', severidad: 'secondary' },
}

export const ESTADOS_REEMBOLSO: Record<EstadoReembolso, { etiqueta: string; severidad: Severidad }> = {
  enviado: { etiqueta: 'Enviado', severidad: 'info' },
  aprobado: { etiqueta: 'Aprobado', severidad: 'success' },
  rechazado: { etiqueta: 'Rechazado', severidad: 'danger' },
  incierto: { etiqueta: 'Sin respuesta', severidad: 'warn' },
}

export const AUTENTICACION: Record<NonNullable<Transaccion['autenticacion']>, string> = {
  autenticada: 'Autenticada',
  intento: 'Intento (el banco no participa)',
  sin_autenticar: 'Sin autenticar',
}

/** Estado del cobro de una compra del sistema (el mismo que en las compras en línea). */
export const ESTADOS_PAGO: Record<EstadoPago, { etiqueta: string; severidad: Severidad }> = {
  completado: { etiqueta: 'Completada', severidad: 'success' },
  rechazado: { etiqueta: 'Rechazada', severidad: 'danger' },
  autenticacion: { etiqueta: 'Sin terminar', severidad: 'secondary' },
  aprobado: { etiqueta: 'Cobrada (registrando)', severidad: 'info' },
  reembolsado: { etiqueta: 'Reembolsada', severidad: 'warn' },
  reembolso_pendiente: { etiqueta: 'Reembolso pendiente', severidad: 'danger' },
}
export const etiquetaPago = (e: EstadoPago) => ESTADOS_PAGO[e] ?? { etiqueta: e, severidad: 'secondary' as const }

export const etiquetaEstado = (e: EstadoTransaccion) => ESTADOS[e] ?? { etiqueta: e, severidad: 'secondary' as const }

/** `AAAA-MM-DD` del día local. */
export function dia(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Por defecto: hoy, sin más filtros. */
export function filtroInicial(empresa: number | null = null, hoy = new Date()): FiltroTransacciones {
  return { empresa, desde: dia(hoy), hasta: dia(hoy), referencia: '', correo: '', tarjeta: '', monto: null, pagina: 1 }
}

/** Días del rango, contando los dos extremos. */
export function diasDelRango(desde: string, hasta: string): number {
  const a = Date.parse(`${desde}T00:00:00Z`)
  const b = Date.parse(`${hasta}T00:00:00Z`)
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.round((b - a) / 86_400_000) + 1
}

/** Lo que impide buscar, o null. */
export function problemaDelFiltro(f: FiltroTransacciones): string | null {
  if (f.empresa === null) return 'Elija la empresa.'
  const dias = diasDelRango(f.desde, f.hasta)
  if (dias < 1) return 'La fecha final es anterior a la inicial.'
  if (dias > MAXIMO_DIAS) return `Busque en ${MAXIMO_DIAS} días o menos.`
  if (f.correo.trim() && !CORREO.test(f.correo.trim())) return 'Escriba el correo completo (la pasarela no busca por una parte).'
  if (f.tarjeta.trim() && !/^\d{4}$/.test(f.tarjeta.trim())) return 'Indique los últimos 4 dígitos de la tarjeta.'
  if (f.referencia.trim() && !/^[A-Za-z0-9_-]{3,64}$/.test(f.referencia.trim())) return 'La referencia solo puede tener letras, números y guiones.'
  return null
}

/** Parámetros de `GET /pagos/transacciones`: solo lo que tiene valor. */
export function aQuery(f: FiltroTransacciones): string {
  const q = new URLSearchParams()
  if (f.empresa !== null) q.set('empresa', String(f.empresa))
  q.set('desde', f.desde)
  q.set('hasta', f.hasta)
  if (f.referencia.trim()) q.set('referencia', f.referencia.trim())
  if (f.correo.trim()) q.set('correo', f.correo.trim().toLowerCase())
  if (f.tarjeta.trim()) q.set('tarjeta', f.tarjeta.trim())
  if (f.monto !== null && f.monto > 0) q.set('monto', f.monto.toFixed(2))
  if (f.pagina > 1) q.set('pagina', String(f.pagina))
  return q.toString()
}

/** Centavos → `"125.50"`, como lo pide el reembolso. */
export const quetzales = (centavos: number) => (centavos / 100).toFixed(2)

/** Lo que impide devolver ese monto (en quetzales), o null. */
export function problemaDelMonto(monto: number | null, topeCentavos: number): string | null {
  if (monto === null || monto <= 0) return 'Indique cuánto devolver.'
  const centavos = Math.round(monto * 100)
  if (Math.abs(monto * 100 - centavos) > 1e-6) return 'Use como mucho dos decimales.'
  if (centavos > topeCentavos) return `Puede devolver hasta Q ${quetzales(topeCentavos)}.`
  return null
}

/** Si ya se puede marcar como «no salió» (el backend lo vuelve a comprobar). */
export const marcableNoSalio = (r: Reembolso, ahora: number) =>
  r.estado === 'incierto' && r.noSalioDesde !== null && ahora >= Date.parse(r.noSalioDesde)

/** Cómo se resolvió una devolución que quedó sin respuesta, o null. */
export function resolucion(r: Reembolso): string | null {
  if (!r.resuelto) return null
  return r.resuelto.usuario
    ? `Marcada como «no salió» por ${r.resuelto.usuario.nombre}${r.resuelto.nota ? `: ${r.resuelto.nota}` : '.'}`
    : 'La pasarela no respondió, pero la muestra entre las relacionadas: salió.'
}

/** La devolución como quedó en `detalle` (el cruce pudo resolverla en la misma respuesta). */
export const comoQuedo = (r: Reembolso, reembolsos: Reembolso[]) => reembolsos.find((x) => x.id === r.id) ?? r
