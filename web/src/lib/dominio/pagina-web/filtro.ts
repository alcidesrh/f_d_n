/**
 * Filtro del listado de compras de la página web (dashboard, ADR-023):
 * estado del formulario → query string de `/api/pagina/compras` (espejo de
 * `App\Venta\EnLinea\FiltroComprasWeb`), rangos rápidos de fechas y la
 * suma de la selección. Funciones puras.
 */
import type { CompraWeb, EstadoPago } from './tipos.ts'

export interface FiltroCompras {
  estados: EstadoPago[]
  /** `AAAA-MM-DD` */
  creadoDesde: string | null
  creadoHasta: string | null
  salidaDesde: string | null
  salidaHasta: string | null
  empresa: number | null
  origen: number | null
  destino: number | null
  idaVuelta: 'todos' | 'si' | 'no'
  facturacion: 'certificada' | 'pendiente' | 'no_aplica' | null
  marca: 'visa' | 'mastercard' | null
  /** Quetzales */
  montoMinimo: number | null
  montoMaximo: number | null
  texto: string
  orden: 'creado' | 'monto' | 'salida'
  direccion: 'asc' | 'desc'
  pagina: number
  porPagina: number
}

export const ESTADOS: Array<{ valor: EstadoPago; etiqueta: string; severidad: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' }> = [
  { valor: 'completado', etiqueta: 'Completada', severidad: 'success' },
  { valor: 'rechazado', etiqueta: 'Rechazada', severidad: 'danger' },
  { valor: 'autenticacion', etiqueta: 'Sin terminar', severidad: 'secondary' },
  { valor: 'aprobado', etiqueta: 'Cobrada (registrando)', severidad: 'info' },
  { valor: 'reembolsado', etiqueta: 'Reembolsada', severidad: 'warn' },
  { valor: 'reembolso_pendiente', etiqueta: 'Reembolso pendiente', severidad: 'danger' },
]

export const etiquetaEstado = (e: EstadoPago) => ESTADOS.find((x) => x.valor === e) ?? { valor: e, etiqueta: e, severidad: 'secondary' as const }

/** Por defecto: las completadas, las más recientes primero (lo que pidió el negocio). */
export function filtroInicial(): FiltroCompras {
  return {
    estados: ['completado'],
    creadoDesde: null,
    creadoHasta: null,
    salidaDesde: null,
    salidaHasta: null,
    empresa: null,
    origen: null,
    destino: null,
    idaVuelta: 'todos',
    facturacion: null,
    marca: null,
    montoMinimo: null,
    montoMaximo: null,
    texto: '',
    orden: 'creado',
    direccion: 'desc',
    pagina: 1,
    porPagina: 25,
  }
}

/** Query string para el backend; sin los valores vacíos. Estados vacíos = todos. */
export function aQuery(f: FiltroCompras): string {
  const p = new URLSearchParams()
  p.set('estado', f.estados.join(','))
  const poner = (k: string, v: string | number | null | undefined) => {
    if (v !== null && v !== undefined && v !== '') p.set(k, String(v))
  }
  poner('creadoDesde', f.creadoDesde)
  poner('creadoHasta', f.creadoHasta)
  poner('salidaDesde', f.salidaDesde)
  poner('salidaHasta', f.salidaHasta)
  poner('empresa', f.empresa)
  poner('origen', f.origen)
  poner('destino', f.destino)
  if (f.idaVuelta !== 'todos') p.set('idaVuelta', f.idaVuelta)
  poner('facturacion', f.facturacion)
  poner('marca', f.marca)
  poner('montoMinimo', f.montoMinimo)
  poner('montoMaximo', f.montoMaximo)
  poner('q', f.texto.trim())
  p.set('orden', f.orden)
  p.set('direccion', f.direccion)
  p.set('pagina', String(f.pagina))
  p.set('porPagina', String(f.porPagina))
  return p.toString()
}

/** Cuántos filtros (además de estado y orden) están activos: para el botón "Más filtros". */
export function filtrosActivos(f: FiltroCompras): number {
  return [
    f.salidaDesde,
    f.salidaHasta,
    f.empresa,
    f.origen,
    f.destino,
    f.idaVuelta !== 'todos' ? f.idaVuelta : null,
    f.facturacion,
    f.marca,
    f.montoMinimo,
    f.montoMaximo,
  ].filter((v) => v !== null && v !== '').length
}

/** Calculadora de la selección: cuántas compras, asientos y cuánto suman. */
export function sumaSeleccion(compras: readonly CompraWeb[]): { compras: number; asientos: number; centavos: number } {
  return compras.reduce(
    (t, c) => ({
      compras: t.compras + 1,
      asientos: t.asientos + c.ventas.reduce((n, v) => n + v.cantidad, 0),
      centavos: t.centavos + c.monto.centavos,
    }),
    { compras: 0, asientos: 0, centavos: 0 },
  )
}

export const quetzales = (centavos: number) =>
  new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' }).format(centavos / 100)
