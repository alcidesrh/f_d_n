/** Textos del seguimiento: horas de Guatemala, duraciones y estados del bus. */
import { ZONA } from '../tiempo/guatemala.ts'
import type { EstadoMovimiento } from './types.ts'

const hora = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true })
const horaSegundos = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
const diaCorto = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })

/** `8:05 p. m.` de un instante en segundos. */
export const horaDe = (epochSeg: number): string => hora.format(new Date(epochSeg * 1000))
export const horaSegundosDe = (epochSeg: number): string => horaSegundos.format(new Date(epochSeg * 1000))
export const diaDe = (epochSeg: number): string => diaCorto.format(new Date(epochSeg * 1000))

/** `2 h 05 min`, `35 min`, `llegando`. */
export function duracion(segundos: number): string {
  if (segundos < 60) return 'llegando'
  const min = Math.round(segundos / 60)
  const h = Math.floor(min / 60)
  return h > 0 ? `${h} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`
}

export const ETIQUETA_ESTADO: Record<EstadoMovimiento, string> = {
  por_salir: 'En la estación, por salir',
  en_ruta: 'En ruta',
  detenido: 'Detenido en una estación',
  llego: 'Llegó a su destino',
}

export const ORIGEN_COORDENADA: Record<string, string> = {
  gps: 'Coordenada de la estación',
  catalogo: 'Ubicación aproximada (por nombre)',
  departamento: 'Ubicación aproximada (centro del departamento)',
}

const diaIso = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })

/** `AAAA-MM-DD` en Guatemala de un instante en segundos. */
export const diaIsoDe = (epochSeg: number): string => diaIso.format(new Date(epochSeg * 1000))
