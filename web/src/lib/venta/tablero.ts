import type { SalidaResumen } from '#lib/dominio/venta/types.ts'

const ZONA = 'America/Guatemala'

/** `AAAA-MM-DD` de un instante, en la hora de Guatemala. */
export const diaDe = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(iso))

/** Cuándo sube el pasajero: la hora en su parada o, si no se sabe, la salida del bus. */
export const horaSube = (r: SalidaResumen) => r.viaje?.sube.hora ?? r.salida

/**
 * Las salidas por el día en que sube el pasajero, en orden de día. Un bus que
 * salió de su origen la víspera y pasa por la parada después de medianoche va
 * con el día en que pasa; cada día aparece una vez aunque las salidas lleguen
 * mezcladas.
 */
export function salidasPorDia(salidas: SalidaResumen[]): { dia: string; iso: string; salidas: SalidaResumen[] }[] {
  const grupos = new Map<string, { dia: string; iso: string; salidas: SalidaResumen[] }>()
  for (const s of salidas) {
    const iso = horaSube(s)
    const dia = diaDe(iso)
    const g = grupos.get(dia)
    if (g) g.salidas.push(s)
    else grupos.set(dia, { dia, iso, salidas: [s] })
  }
  return [...grupos.values()].sort((a, b) => a.dia.localeCompare(b.dia))
}
