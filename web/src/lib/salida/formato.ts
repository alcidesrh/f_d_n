/** Cómo se escriben las fechas de las salidas (hora de Guatemala). */
import { ZONA } from '#lib/dominio/tiempo/guatemala.ts'

const larga = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
const media = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const dia = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })
const hora = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' })
const fechaSola = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, day: 'numeric', month: 'short', year: 'numeric' })

export const fechaLarga = (iso: string) => larga.format(new Date(iso))
export const fechaMedia = (iso: string) => media.format(new Date(iso))
export const diaCorto = (iso: string) => dia.format(new Date(iso))
export const horaCorta = (iso: string) => hora.format(new Date(iso))
export const soloFecha = (iso: string) => fechaSola.format(new Date(iso))
export const ocupacionTexto = (vendidos: number, capacidad: number | null) => (capacidad ? `${vendidos} de ${capacidad}` : String(vendidos))
