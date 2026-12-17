/**
 * Reportes de venta de boletos (cuadre, detalle de factura, voucher):
 * valores iniciales, validación, query y cifras de la vista previa.
 * Las fechas van como `AAAA-MM-DD`, como las da un `<input type="date">`.
 * Funciones puras (espejo de `App\Reporte\Filtro*`).
 */
import type { Cifra, OpcionesReporte, ResumenCuadre, ResumenDetalle, ResumenVoucher, TotalMoneda } from './tipos.ts'

/** Máximo de días de un rango (`FiltroDetalle::MAX_DIAS`, `FiltroEncomiendas::MAX_DIAS`). */
export const MAX_DIAS = 62

export interface Rango {
  desde: string | null
  /** Vacío: el mismo día que `desde`. */
  hasta: string | null
}

export interface FiltroCuadre {
  fecha: string | null
  estacion: number | null
  empresa: number | null
  moneda: string | null
}

export interface FiltroDetalle extends Rango {
  estacion: number | null
  empresa: number | null
  autorizacion: string
  referencia: string
  soloTarjetas: boolean
  soloReferencias: boolean
}

export interface FiltroVoucher extends Rango {
  estacion: number | null
  empresa: number | null
}

const utc = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number)
  return Date.UTC(a!, m! - 1, d!)
}

/** Días de `desde` a `hasta` (0 si son el mismo). Sin horas de por medio, el cambio de hora no lo desvía. */
export const diasEntre = (desde: string, hasta: string) => Math.round((utc(hasta) - utc(desde)) / 86_400_000)

/** Primer problema de un rango, o null. */
export function errorRango(r: Rango): string | null {
  if (!r.desde) return 'Elige la fecha o el rango de fechas.'
  if (r.hasta && r.hasta < r.desde) return 'La fecha final es anterior a la inicial.'
  if (r.hasta && diasEntre(r.desde, r.hasta) >= MAX_DIAS) return `El rango no puede pasar de ${MAX_DIAS} días.`
  return null
}

export const cuadreInicial = (o: OpcionesReporte): FiltroCuadre => ({
  fecha: o.hoy,
  estacion: o.alcance.estacion,
  empresa: o.alcance.empresa,
  moneda: o.monedas.find((m) => m.sigla === 'GTQ')?.sigla ?? o.monedas[0]?.sigla ?? null,
})

export const detalleInicial = (o: OpcionesReporte): FiltroDetalle => ({
  desde: o.hoy,
  hasta: o.hoy,
  estacion: o.alcance.estacion,
  empresa: o.alcance.empresa,
  autorizacion: '',
  referencia: '',
  soloTarjetas: false,
  soloReferencias: false,
})

export const voucherInicial = (o: OpcionesReporte): FiltroVoucher => ({
  desde: o.hoy,
  hasta: o.hoy,
  estacion: o.alcance.estacion,
  empresa: o.alcance.empresa,
})

export function errorCuadre(f: FiltroCuadre): string | null {
  if (!f.fecha) return 'Elige la fecha de venta.'
  if (!f.moneda) return 'Elige la moneda.'
  return null
}

export function aQuery(pares: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(pares)) {
    if (v === null || v === undefined || v === '' || v === false) continue
    p.set(k, v === true ? '1' : String(v))
  }
  return p.toString()
}

/** Query del cuadre (sin `formato`), o null si el filtro no es válido. */
export function cuadreQuery(f: FiltroCuadre): string | null {
  if (errorCuadre(f)) return null
  return aQuery({ fecha: f.fecha, estacion: f.estacion, empresa: f.empresa, moneda: f.moneda })
}

export function detalleQuery(f: FiltroDetalle): string | null {
  if (errorRango(f)) return null
  return aQuery({
    desde: f.desde,
    hasta: f.hasta || f.desde,
    estacion: f.estacion,
    empresa: f.empresa,
    autorizacion: f.autorizacion.trim(),
    referencia: f.referencia.trim(),
    soloTarjetas: f.soloTarjetas,
    soloReferencias: f.soloReferencias,
  })
}

export function voucherQuery(f: FiltroVoucher): string | null {
  if (errorRango(f)) return null
  return aQuery({ desde: f.desde, hasta: f.hasta || f.desde, estacion: f.estacion, empresa: f.empresa })
}

const numero = new Intl.NumberFormat('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Centavos → `GTQ 1,234.50` (el mismo formato de los PDF). */
export const importe = (centavos: number, moneda: string) => `${moneda} ${numero.format(centavos / 100)}`

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-GT')} ${n === 1 ? uno : varios}`

export function cifrasCuadre(r: ResumenCuadre): Cifra[] {
  return [
    { etiqueta: 'Recibido', valor: importe(r.recibido, r.moneda), destacada: true },
    { etiqueta: 'Facturado', valor: importe(r.facturado, r.moneda) },
    { etiqueta: 'Boletos vendidos', valor: r.boletos },
    { etiqueta: 'Ventas', valor: r.ventas },
    ...(r.anulado ? [{ etiqueta: 'Anulado', valor: importe(r.anulado, r.moneda), alerta: true }] : []),
  ]
}

/** Lo que trae el cuadre, en palabras: «3 usuarios», «12 salidas»… */
export function seccionesCuadre(r: ResumenCuadre): string[] {
  return [
    plural(r.usuarios, 'usuario', 'usuarios'),
    plural(r.salidas, 'salida', 'salidas'),
    ...(r.prepagados ? [plural(r.prepagados, 'prepagado', 'prepagados')] : []),
    ...(r.tarjetas ? [plural(r.tarjetas, 'venta con tarjeta', 'ventas con tarjeta')] : []),
    ...(r.anulados ? [plural(r.anulados, 'boleto anulado', 'boletos anulados')] : []),
  ]
}

const totales = (lista: TotalMoneda[], prefijo: string): Cifra[] =>
  lista.map((t) => ({ etiqueta: `${prefijo} en ${t.moneda}, ${plural(t.cantidad, 'boleto', 'boletos')}`, valor: importe(t.total, t.moneda), destacada: true }))

export function cifrasDetalle(r: ResumenDetalle): Cifra[] {
  return [
    ...totales(r.totales, 'Total'),
    { etiqueta: 'Boletos', valor: r.cantidad },
    { etiqueta: 'Con tarjeta', valor: r.conTarjeta },
    ...(r.sinFactura ? [{ etiqueta: 'Sin número DTE', valor: r.sinFactura, alerta: true }] : []),
  ]
}

export function cifrasVoucher(r: ResumenVoucher): Cifra[] {
  return [...totales(r.totales, 'Importe'), { etiqueta: 'Vouchers', valor: r.cantidad }, { etiqueta: 'Días con vouchers', valor: r.dias }]
}

/** Parte del nombre de un archivo: `2026-10-03` → `20261003`. */
export const compacto = (dia: string) => dia.replace(/-/g, '')
