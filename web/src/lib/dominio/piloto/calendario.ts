/** El calendario del piloto (ADR-085): reglas puras, en la hora de Guatemala. */
import type { SalidaPiloto } from './tipos.ts'

const ZONA = 'America/Guatemala'
const dos = (n: number) => String(n).padStart(2, '0')

/** `AAAA-MM-DD` de un instante, en Guatemala. */
export function diaGuatemala(iso: string): string {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? ''
  return `${v('year')}-${v('month')}-${v('day')}`
}

/** `AAAA-MM-DD` de una fecha del calendario (sus campos locales). */
export const aDia = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

/** El mes que contiene `d`, de su día 1 al último. */
export function rangoDelMes(anio: number, mes: number): { desde: string; hasta: string } {
  const ultimo = new Date(anio, mes + 1, 0).getDate()
  return { desde: `${anio}-${dos(mes + 1)}-01`, hasta: `${anio}-${dos(mes + 1)}-${dos(ultimo)}` }
}

/** Las salidas por día (`AAAA-MM-DD` en Guatemala), en orden de hora. */
export function porDia(salidas: SalidaPiloto[]): Map<string, SalidaPiloto[]> {
  const mapa = new Map<string, SalidaPiloto[]>()
  for (const s of [...salidas].sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''))) {
    if (!s.fecha) continue
    const dia = diaGuatemala(s.fecha)
    mapa.set(dia, [...(mapa.get(dia) ?? []), s])
  }
  return mapa
}

/** `6:30 a. m.` en Guatemala. */
export const horaGuatemala = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA }).format(new Date(iso)) : '—'

export const ESTADOS: Record<SalidaPiloto['estado'], string> = {
  programada: 'Programada',
  abordando: 'Abordando',
  iniciada: 'En ruta',
  finalizada: 'Finalizada',
  cancelada: 'Anulada',
}
