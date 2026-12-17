/**
 * El recorrido de la cabecera: las últimas pantallas visitadas, de la más vieja
 * a la actual, sin repetir pantalla (puro). Volver a una la pasa al final con su
 * dirección más reciente.
 */

export interface Paso {
  /** El nombre de la pantalla en el catálogo: dos visitas a la misma cuentan una vez. */
  pantalla: string
  /** Dirección con su consulta, para volver tal como se dejó. */
  href: string
  titulo: string
  icono: string
}

export const MAXIMO_PASOS = 4

export function anotarPaso(pasos: readonly Paso[], paso: Paso, maximo = MAXIMO_PASOS): Paso[] {
  return [...pasos.filter((p) => p.pantalla !== paso.pantalla), paso].slice(-maximo)
}

/** Lo guardado puede venir de otra versión: se queda solo lo que tiene forma de paso. */
export function leerPasos(texto: string | null): Paso[] {
  if (!texto) return []
  try {
    const datos: unknown = JSON.parse(texto)
    if (!Array.isArray(datos)) return []
    return datos
      .filter((p): p is Paso => !!p && typeof p === 'object' && ['pantalla', 'href', 'titulo', 'icono'].every((k) => typeof (p as Record<string, unknown>)[k] === 'string'))
      .filter((p) => p.href.startsWith('/'))
      .slice(-MAXIMO_PASOS)
  } catch {
    return []
  }
}
