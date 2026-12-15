/**
 * Reportes de encomiendas (`/api/reportes/encomiendas/*`, ADR-035): qué pide
 * cada uno, valores iniciales, validación, query, nombre del archivo y las
 * cifras de la vista previa. Funciones puras (espejo de
 * `App\Reporte\Encomienda\FiltroEncomiendas`).
 */
import { aQuery, compacto, errorRango, importe, type Rango } from './filtro.ts'
import type { Cifra, FormatoReporte, OpcionesReporteEncomienda, ResumenEncomienda } from './tipos.ts'

export type ReporteEncomiendaId = 'manifiesto' | 'cuadre' | 'detalle-factura' | 'detalle-general' | 'guia-interna' | 'pendientes-entrega'
export type ReporteEncomiendaFormulario = Exclude<ReporteEncomiendaId, 'manifiesto'>

type Campo = 'estacion' | 'empresa' | 'origen' | 'destino' | 'casillas'

export interface ConfigReporteEncomienda {
  titulo: string
  descripcion: string
  /** Un día, un rango o ninguno. */
  fechas: 'dia' | 'rango' | null
  etiquetaFecha?: string
  campos: Campo[]
  etiquetaEstacion?: string
  formatos: FormatoReporte[]
  /** Reporte de caja: pide `reporte.encomiendas`. */
  caja: boolean
}

export const REPORTES_ENCOMIENDA: Record<ReporteEncomiendaFormulario, ConfigReporteEncomienda> = {
  cuadre: {
    titulo: 'Cuadre de encomiendas',
    descripcion: 'Lo facturado al recibir, lo cobrado al entregar, lo enviado por salida y lo anulado en el día.',
    fechas: 'dia',
    etiquetaFecha: 'Fecha',
    campos: ['estacion', 'empresa'],
    etiquetaEstacion: 'Estación',
    formatos: ['pdf'],
    caja: true,
  },
  'detalle-factura': {
    titulo: 'Detalle de factura de encomiendas',
    descripcion: 'Cada encomienda cobrada con su factura electrónica, por día de cobro y destino.',
    fechas: 'rango',
    etiquetaFecha: 'Fecha de cobro',
    campos: ['estacion', 'empresa'],
    etiquetaEstacion: 'Estación de cobro',
    formatos: ['pdf', 'xlsx'],
    caja: true,
  },
  'detalle-general': {
    titulo: 'Detalle general de encomiendas',
    descripcion: 'Las registradas por día, origen y destino, con lo pagado y lo por cobrar.',
    fechas: 'rango',
    etiquetaFecha: 'Fecha de registro',
    campos: ['empresa', 'origen', 'destino', 'casillas'],
    formatos: ['pdf', 'xlsx'],
    caja: false,
  },
  'guia-interna': {
    titulo: 'Detalle de guías internas',
    descripcion: 'Las encomiendas sin cobro (autorización interna), con su motivo.',
    fechas: 'rango',
    etiquetaFecha: 'Fecha de emisión',
    campos: ['estacion', 'empresa'],
    etiquetaEstacion: 'Estación de emisión',
    formatos: ['pdf'],
    caja: true,
  },
  'pendientes-entrega': {
    titulo: 'Encomiendas pendientes de entregar',
    descripcion: 'Las que van hacia la estación y no se han entregado, con los días que llevan.',
    fechas: null,
    campos: ['estacion', 'empresa', 'casillas'],
    etiquetaEstacion: 'Estación de entrega',
    formatos: ['pdf'],
    caja: false,
  },
}

export const esReporteEncomienda = (id: string): id is ReporteEncomiendaFormulario => Object.hasOwn(REPORTES_ENCOMIENDA, id)

export interface FiltroEncomienda extends Rango {
  estacion: number | null
  empresa: number | null
  origen: number | null
  destino: number | null
  soloFacturado: boolean
  soloPorCobrar: boolean
}

export const filtroEncomiendaInicial = (o: OpcionesReporteEncomienda): FiltroEncomienda => ({
  desde: o.hoy,
  hasta: o.hoy,
  estacion: o.alcance.estacion,
  empresa: o.alcance.empresa,
  origen: null,
  destino: null,
  soloFacturado: false,
  soloPorCobrar: false,
})

/** Primer problema del filtro, o null si se puede consultar. */
export function errorEncomienda(c: ConfigReporteEncomienda, f: FiltroEncomienda): string | null {
  if (!c.fechas) return null
  if (c.fechas === 'dia') return f.desde ? null : 'Elige la fecha.'
  return errorRango(f)
}

/** Query del reporte (sin `formato`), o null si el filtro no es válido. Solo lleva lo que el reporte usa. */
export function encomiendaQuery(c: ConfigReporteEncomienda, f: FiltroEncomienda): string | null {
  if (errorEncomienda(c, f)) return null
  const usa = (campo: Campo) => c.campos.includes(campo)
  return aQuery({
    desde: c.fechas ? f.desde : null,
    hasta: c.fechas === 'rango' ? f.hasta || f.desde : null,
    estacion: usa('estacion') ? f.estacion : null,
    empresa: usa('empresa') ? f.empresa : null,
    origen: usa('origen') ? f.origen : null,
    destino: usa('destino') ? f.destino : null,
    soloFacturado: usa('casillas') && f.soloFacturado,
    soloPorCobrar: usa('casillas') && f.soloPorCobrar,
  })
}

/** Nombre del archivo descargado (sin extensión). */
export function nombreArchivo(id: ReporteEncomiendaFormulario, f: FiltroEncomienda, hoy: string): string {
  const base = `encomiendas_${id.replace(/-/g, '_')}`
  if (id === 'pendientes-entrega' || !f.desde) return `${base}_${compacto(hoy)}`
  if (id === 'cuadre') return `${base}_${compacto(f.desde)}`
  return `${base}_${compacto(f.desde)}_${compacto(f.hasta || f.desde)}`
}

const q = (centavos: number) => importe(centavos, 'GTQ')
const n = (r: ResumenEncomienda, k: string) => (typeof r[k] === 'number' ? (r[k] as number) : 0)
const conCantidad = (etiqueta: string, cantidad: number) => `${etiqueta}, ${cantidad.toLocaleString('es-GT')}`

/** Las cifras de la vista previa de cada reporte, a partir de su `formato=resumen`. */
export function cifrasEncomienda(id: ReporteEncomiendaId, r: ResumenEncomienda): Cifra[] {
  switch (id) {
    case 'cuadre':
      return [
        { etiqueta: 'Ingreso del día', valor: q(n(r, 'ingreso')), destacada: true },
        { etiqueta: conCantidad('Facturado al recibir', n(r, 'facturadas')), valor: q(n(r, 'facturado')) },
        { etiqueta: conCantidad('Cobrado al entregar', n(r, 'cobradas')), valor: q(n(r, 'cobrado')) },
        { etiqueta: conCantidad('Por cobrar registrado', n(r, 'porCobrarCantidad')), valor: q(n(r, 'porCobrar')) },
        { etiqueta: 'Guías internas', valor: n(r, 'internas') },
        { etiqueta: 'Salidas con encomiendas', valor: n(r, 'salidas') },
        { etiqueta: 'Sin enviar del día', valor: n(r, 'pendientesEnvio'), alerta: n(r, 'pendientesEnvio') > 0 },
        { etiqueta: 'Anuladas', valor: n(r, 'anuladas'), alerta: n(r, 'anuladas') > 0 },
      ]
    case 'detalle-factura':
      return [
        { etiqueta: conCantidad('Total facturado', n(r, 'cantidad')), valor: q(n(r, 'total')), destacada: true },
        { etiqueta: 'Pagadas al recibir', valor: n(r, 'pagadas') },
        { etiqueta: 'Por cobrar entregadas', valor: n(r, 'porCobrar') },
        { etiqueta: 'Sin número DTE', valor: n(r, 'pendientes'), alerta: n(r, 'pendientes') > 0 },
      ]
    case 'detalle-general':
      return [
        { etiqueta: 'Pagado', valor: q(n(r, 'pagado')), destacada: true },
        { etiqueta: 'Por cobrar', valor: q(n(r, 'porCobrar')), destacada: true },
        { etiqueta: 'Encomiendas', valor: n(r, 'cantidad') },
        { etiqueta: 'Bultos', valor: n(r, 'bultos') },
        { etiqueta: 'Anuladas (no suman)', valor: n(r, 'anuladas') },
      ]
    case 'guia-interna':
      return [
        { etiqueta: 'Guías internas', valor: n(r, 'cantidad'), destacada: true },
        { etiqueta: 'Bultos', valor: n(r, 'bultos') },
        { etiqueta: 'Días con guías', valor: n(r, 'dias') },
        { etiqueta: 'Anuladas', valor: n(r, 'anuladas') },
      ]
    case 'pendientes-entrega': {
      const dias = n(r, 'masAntigua')
      return [
        { etiqueta: 'Pendientes', valor: n(r, 'cantidad'), destacada: true },
        { etiqueta: 'Bultos', valor: n(r, 'bultos') },
        { etiqueta: 'Por cobrar', valor: q(n(r, 'porCobrar')) },
        { etiqueta: 'La más antigua', valor: `${dias} ${dias === 1 ? 'día' : 'días'}`, alerta: dias > 7 },
      ]
    }
    case 'manifiesto':
      return [
        { etiqueta: 'Encomiendas', valor: n(r, 'cantidad'), destacada: true },
        { etiqueta: 'Bultos', valor: n(r, 'bultos') },
        { etiqueta: 'Destinos', valor: n(r, 'destinos') },
        { etiqueta: 'Por cobrar', valor: q(n(r, 'porCobrar')) },
      ]
  }
}

