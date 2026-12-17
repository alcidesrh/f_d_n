/**
 * La «cabina» de la app de pilotos: de noche la pantalla va oscura para no
 * encandilar al que maneja. La noche se cuenta en la hora de Guatemala (sin
 * horario de verano), de 18:00 a 5:59, sea cual sea la zona del teléfono.
 */
const HORA_GT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Guatemala' })

export const ANOCHECE = 18
export const AMANECE = 6

export function esDeNoche(ahora: Date): boolean {
  const h = Number(HORA_GT.format(ahora))
  return h >= ANOCHECE || h < AMANECE
}
