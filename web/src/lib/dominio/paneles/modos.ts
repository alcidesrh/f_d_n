/**
 * Los modos de una barra lateral (menú de la izquierda, administración de la
 * derecha) en pantalla ancha: con textos, solo íconos u oculta. Se recuerda
 * el modo anterior para volver a él desde «oculta».
 */
export type ModoPanel = 'abierto' | 'mini' | 'cerrado'
export const MODOS_PANEL: ModoPanel[] = ['abierto', 'mini', 'cerrado']

export interface EstadoPanel {
  modo: ModoPanel
  previo: ModoPanel
}

/** A qué modos se puede pasar desde uno: desde oculta solo se vuelve al anterior. */
export function modosDesde(estado: EstadoPanel): ModoPanel[] {
  if (estado.modo === 'cerrado') return [estado.previo === 'cerrado' ? 'abierto' : estado.previo]
  return MODOS_PANEL.filter((m) => m !== estado.modo)
}

/** Pasa a `modo` guardando el actual como anterior; el mismo modo no cambia nada. */
export function cambiarModo(estado: EstadoPanel, modo: ModoPanel): EstadoPanel {
  return modo === estado.modo ? estado : { modo, previo: estado.modo }
}

/** Desde oculta, vuelve al modo que tenía (con textos si no hay otro). */
export function volver(estado: EstadoPanel): EstadoPanel {
  return cambiarModo(estado, estado.previo === 'cerrado' ? 'abierto' : estado.previo)
}

/** Lo guardado, si sirve; si no, el estado inicial. */
export function leerEstado(guardado: unknown, inicial: EstadoPanel): EstadoPanel {
  const g = guardado as Partial<EstadoPanel> | null
  const valido = (m: unknown): m is ModoPanel => MODOS_PANEL.includes(m as ModoPanel)
  if (!g || !valido(g.modo)) return inicial
  return { modo: g.modo, previo: valido(g.previo) ? g.previo : inicial.previo }
}

/** Acordeón: abrir un hermano cierra el que estaba; tocar el abierto lo cierra. */
export function alternar(abierto: number | null, id: number): number | null {
  return abierto === id ? null : id
}
