/**
 * Filtro del listado de salidas (espejo de `App\Salida\FiltroSalidas`):
 * estado del formulario → query string de `/api/gestion-salidas`, estados
 * con su etiqueta y utilidades de fechas. Funciones puras.
 */
import type { EstadoSalida } from './types.ts'

export interface FiltroSalidas {
  /** Vacío = todos. */
  estados: EstadoSalida[]
  /** Vacío = todas. */
  empresas: number[]
  ruta: number | null
  bus: number | null
  /** `AAAA-MM-DD` (todo el día) o `AAAA-MM-DDTHH:MM` (hasta ese minuto), inclusive */
  desde: string | null
  hasta: string | null
  /** `HH:MM`: solo las salidas a esa hora exacta, en cada día de `desde`–`hasta` (con ambos). */
  hora: string | null
  /** `proximas`: iniciadas, abordando y programadas de la más próxima a la más lejana. */
  orden: 'proximas' | 'fecha'
  direccion: 'asc' | 'desc'
  pagina: number
  porPagina: number
}

type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'

export const ESTADOS: Array<{ valor: EstadoSalida; etiqueta: string; severidad: Severidad }> = [
  { valor: 'iniciada', etiqueta: 'En ruta', severidad: 'success' },
  { valor: 'abordando', etiqueta: 'Abordando', severidad: 'info' },
  { valor: 'programada', etiqueta: 'Programada', severidad: 'secondary' },
  { valor: 'finalizada', etiqueta: 'Finalizada', severidad: 'contrast' },
  { valor: 'cancelada', etiqueta: 'Anulada', severidad: 'danger' },
]

export const etiquetaEstado = (e: EstadoSalida) => ESTADOS.find((x) => x.valor === e) ?? { valor: e, etiqueta: e, severidad: 'secondary' as const }

/**
 * Marca o quita un estado de los que se ven (casillas), en el orden de `ESTADOS`.
 * Nunca deja ninguno: sin estados el backend devolvería todos, anuladas incluidas,
 * así que quitar el último no hace nada.
 */
export function marcarEstado(actuales: EstadoSalida[], valor: EstadoSalida, marcada: boolean): EstadoSalida[] {
  const nuevos = ESTADOS.map((e) => e.valor).filter((v) => (v === valor ? marcada : actuales.includes(v)))
  return nuevos.length ? nuevos : actuales
}

/** Por defecto: sin finalizadas ni anuladas, las en curso primero y luego las más próximas. */
export function filtroInicial(): FiltroSalidas {
  return {
    estados: ['iniciada', 'abordando', 'programada'],
    empresas: [],
    ruta: null,
    bus: null,
    desde: null,
    hasta: null,
    hora: null,
    orden: 'proximas',
    direccion: 'asc',
    pagina: 1,
    porPagina: 25,
  }
}

/** Query string para el backend; sin los valores vacíos. Estados vacíos = todos. */
export function aQuery(f: FiltroSalidas): string {
  const p = new URLSearchParams()
  p.set('estado', f.estados.join(','))
  if (f.empresas.length) p.set('empresa', f.empresas.join(','))
  for (const k of ['ruta', 'bus', 'desde', 'hasta', 'hora'] as const) {
    const v = f[k]
    if (v !== null && v !== '') p.set(k, String(v))
  }
  p.set('orden', f.orden)
  if (f.orden === 'fecha') p.set('direccion', f.direccion)
  p.set('pagina', String(f.pagina))
  p.set('porPagina', String(f.porPagina))
  return p.toString()
}

/** Cuántos filtros (además del estado) están activos: para el botón "Filtros". */
export function filtrosActivos(f: FiltroSalidas): number {
  return [f.ruta, f.bus, f.desde, f.hasta].filter((v) => v !== null && v !== '').length + (f.empresas.length ? 1 : 0)
}

const dos = (n: number) => String(n).padStart(2, '0')

/** `Date` local → `AAAA-MM-DD`. */
export const aDia = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

/** `AAAA-MM-DD` → `Date` local a medianoche. */
export function deDia(s: string): Date {
  const [a, m, d] = s.split('-').map(Number)
  return new Date(a!, m! - 1, d)
}

/** `Date` local → `AAAA-MM-DDTHH:MM` (lo que espera la edición de una salida). */
export const aFechaHora = (d: Date) => `${aDia(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`

/**
 * Cuánto se corren las idénticas al editar una salida de `antes` a `despues`
 * (ADR-024): los días de calendario que se movió y la hora nueva, como
 * «2 días después, a las 09:30» o, en el mismo día, «a las 09:30, cada una
 * en su día». Null si no se mueve.
 */
export function corrimiento(antes: Date, despues: Date): string | null {
  const dias = Math.round((deDia(aDia(despues)).getTime() - deDia(aDia(antes)).getTime()) / 86_400_000)
  const hora = aFechaHora(despues).slice(11)
  if (!dias) return hora === aFechaHora(antes).slice(11) ? null : `a las ${hora}, cada una en su día`
  const n = Math.abs(dias)
  return `${n} ${n === 1 ? 'día' : 'días'} ${dias > 0 ? 'después' : 'antes'}, a las ${hora}`
}

/** `HH:MM` de una fecha ISO, en hora local. */
export const horaDe = (iso: string) => {
  const d = new Date(iso)
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
