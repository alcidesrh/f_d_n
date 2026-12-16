import { destinoDeItem, type NavItem } from '#lib/estado/menus.svelte.ts'

/** Si un destino del menú es la pantalla de `ruta` (o una de sus hijas). */
export function esActivo(href: string | null, ruta: string): boolean {
  if (!href) return false
  const camino = href.split(/[?#]/)[0]!
  return camino === '/' ? ruta === '/' : ruta === camino || ruta.startsWith(`${camino}/`)
}

/** Si alguno de los ítems (o sus hijos) lleva a la pantalla de `ruta`. */
export function contieneActivo(items: NavItem[], ruta: string): boolean {
  return items.some((i) => esActivo(destinoDeItem(i), ruta) || contieneActivo(i.children, ruta))
}

/**
 * Duración de una transición de Svelte: la de diseño por el factor de
 * «Animaciones» (`--ap-movimiento`, Mi cuenta → Apariencia), y cero si el
 * equipo pide menos movimiento. Con `soloApariencia` manda solo «Animaciones»:
 * así se mueven las barras laterales, como en el frontend anterior, aunque el
 * sistema tenga las animaciones apagadas.
 */
export function duracion(ms: number, { soloApariencia = false }: { soloApariencia?: boolean } = {}): number {
  if (!soloApariencia && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  if (typeof document === 'undefined') return ms
  const factor = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ap-movimiento'))
  return Number.isFinite(factor) ? Math.round(ms * Math.max(0, factor)) : ms
}
