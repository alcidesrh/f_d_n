/** Alertas de afectaciones: las graves y urgentes que interrumpen la sesión de quien las atiende. */
import type { AlertaAfectacion } from './tipos.ts'

/** Cada cuánto se vuelven a pedir mientras hay sesión. */
export const CADA_MS = 60_000

/** Quien atiende afectaciones (o a los pilotos) recibe sus alertas. */
export const ATIENDE_AFECTACIONES = ['piloto.logistica', 'piloto.administracion', 'afectacion.flota', 'afectacion.informatica', 'afectacion.insumos', 'afectacion.instalaciones', 'afectacion.supervisar']

/** Las que el aviso muestra: las no revisadas, lo urgente primero (el backend ya las ordena). */
export function porMostrar(alertas: AlertaAfectacion[], revisadas: ReadonlySet<number>): AlertaAfectacion[] {
  return alertas.filter((a) => !revisadas.has(a.id))
}
