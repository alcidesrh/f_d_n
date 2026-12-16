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

/** Duración de una transición: cero si quien usa la app pidió menos movimiento. */
export function duracion(ms: number): number {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms
}
