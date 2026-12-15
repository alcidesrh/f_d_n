/** Las horas del negocio son las de Guatemala, sin importar el reloj del equipo. */
export const ZONA = 'America/Guatemala'

const hora12 = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true })
const fechaLarga = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' })

/** `8:05` y `a. m.` por separado: en grande la hora, en chico el período. */
export function partesHora(d: Date): { hora: string; periodo: string } {
  const partes = hora12.formatToParts(d)
  const hora = partes.filter((p) => p.type === 'hour' || p.type === 'minute' || p.type === 'literal').map((p) => p.value).join('').trim()
  const periodo = partes.find((p) => p.type === 'dayPeriod')?.value ?? ''
  return { hora: hora.replace(/\s+$/, ''), periodo }
}

export const fechaDeHoy = (d: Date) => {
  const t = fechaLarga.format(d)
  return t.charAt(0).toUpperCase() + t.slice(1)
}
