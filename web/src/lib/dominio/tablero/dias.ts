/** Días del tablero (`AAAA-MM-DD` en la hora de Guatemala) y empresas elegidas. Puro (con pruebas). */
import { ZONA } from '#lib/dominio/tiempo/guatemala.ts'

const formato = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })

/** El día de Guatemala en ese instante. */
export const diaDe = (d: Date) => formato.format(d)

/** `AAAA-MM-DD` más `n` días (negativo, antes). */
export function sumarDias(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number)
  const f = new Date(Date.UTC(y!, m! - 1, d! + n))
  return f.toISOString().slice(0, 10)
}

/** El lunes de la semana del día. */
export function lunesDe(dia: string): string {
  const [y, m, d] = dia.split('-').map(Number)
  const semana = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()
  return sumarDias(dia, -((semana + 6) % 7))
}

export const inicioDeMes = (dia: string) => `${dia.slice(0, 8)}01`

/**
 * Las empresas marcadas, limpias: solo las que hay, sin repetir y en orden.
 * Marcarlas todas es lo mismo que «Todas» (la lista vacía).
 */
export function elegirEmpresas(elegidas: number[], opciones: number[]): number[] {
  const validas = [...new Set(elegidas)].filter((id) => opciones.includes(id)).sort((a, b) => a - b)
  return validas.length === opciones.length ? [] : validas
}
