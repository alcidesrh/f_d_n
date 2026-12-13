/**
 * «Reportar afectación» de la app del piloto (ADR-085), reglas puras: los
 * cuatro pasos (qué pasa, el detalle, la urgencia y el resumen), qué falta
 * en cada uno y el cuerpo que se envía. Quién la atiende y cómo insiste el
 * centinela lo decide el backend.
 */

export type TipoReportePiloto = 'bus' | 'externa' | 'pasajeros'
export type UrgenciaPiloto = 'normal' | 'grave' | 'urgente'

export interface BorradorReporte {
  tipo: TipoReportePiloto | null
  partes: string[]
  descripcion: string
  urgencia: UrgenciaPiloto | null
}

export const PASOS = ['Tipo', 'Afectación', 'Urgencia', 'Resumen'] as const
export const MAX_DETALLE = 2000

export const TIPOS: {
  valor: TipoReportePiloto
  etiqueta: string
  explicacion: string
  icono: string
}[] = [
  {
    valor: 'bus',
    etiqueta: 'Bus',
    explicacion: 'Una falla del bus que conduce.',
    icono: 'directions-bus-outline',
  },
  {
    valor: 'externa',
    etiqueta: 'Externa',
    explicacion: 'Algo de fuera: tránsito, bloqueo, clima, la vía.',
    icono: 'traffic-outline',
  },
  {
    valor: 'pasajeros',
    etiqueta: 'Pasajeros',
    explicacion: 'Un problema con pasajeros a bordo.',
    icono: 'groups-outline',
  },
]

export const URGENCIAS: { valor: UrgenciaPiloto; etiqueta: string; explicacion: string }[] = [
  { valor: 'normal', etiqueta: 'Puede esperar', explicacion: 'Se atiende en el día.' },
  { valor: 'grave', etiqueta: 'Grave', explicacion: 'Logística recibe una alerta en pantalla.' },
  {
    valor: 'urgente',
    etiqueta: 'Urgente',
    explicacion: 'Alerta a logística y a administración enseguida.',
  },
]

export const vacio = (): BorradorReporte => ({
  tipo: null,
  partes: [],
  descripcion: '',
  urgencia: null,
})

/** Lo que falta para pasar del paso `paso` (0 a 3); null si se puede seguir. */
export function faltaEnPaso(paso: number, b: BorradorReporte): string | null {
  if (paso >= 0 && !b.tipo) return 'Elija qué tipo de afectación es.'
  if (paso >= 1) {
    const detalle = b.descripcion.trim()
    if (detalle.length > MAX_DETALLE)
      return `La descripción admite hasta ${MAX_DETALLE} caracteres.`
    if (b.tipo === 'bus') {
      if (!b.partes.length) return 'Marque qué partes del bus están afectadas.'
      if (b.partes.includes('Otra') && !detalle) return 'Describa la otra parte afectada.'
    } else if (!detalle) return 'Describa la afectación.'
  }
  if (paso >= 2 && !b.urgencia) return 'Elija la urgencia.'
  return null
}

/** El cuerpo de `POST /api/piloto/afectaciones`. */
export function cuerpo(b: BorradorReporte) {
  return {
    tipo: b.tipo,
    partes: b.tipo === 'bus' ? b.partes : [],
    descripcion: b.descripcion.trim(),
    urgencia: b.urgencia,
  }
}

export const etiquetaTipo = (t: TipoReportePiloto | null) =>
  TIPOS.find((x) => x.valor === t)?.etiqueta ?? '—'
export const etiquetaUrgencia = (u: UrgenciaPiloto | null) =>
  URGENCIAS.find((x) => x.valor === u)?.etiqueta ?? '—'
