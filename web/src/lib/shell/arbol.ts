import { destinoDeItem, type NavItem } from '#lib/estado/menus.svelte.ts'

/** Si un destino del menú es la pantalla de `ruta` (o una de sus hijas). */
export function esActivo(href: string | null, ruta: string): boolean {
  if (!href) return false
  const camino = href.split(/[?#]/)[0]!
  return camino === '/' ? ruta === '/' : ruta === camino || ruta.startsWith(`${camino}/`)
}

const camino = (href: string) => href.split(/[?#]/)[0]!

/**
 * El destino del menú que marca la pantalla de `ruta`: de los que la contienen,
 * el más largo. Así en /encomiendas/registrar se marca «Registrar» y no también
 * «Buscar» (/encomiendas), que es su padre en la ruta pero otro ítem del menú.
 */
export function destinoActivo(items: NavItem[], ruta: string): string | null {
  let mejor: string | null = null
  const recorrer = (lista: NavItem[]) => {
    for (const i of lista) {
      const href = destinoDeItem(i)
      if (href && esActivo(href, ruta)) {
        const c = camino(href)
        if (mejor === null || c.length > mejor.length) mejor = c
      }
      recorrer(i.children)
    }
  }
  recorrer(items)
  return mejor
}

/** Si el ítem lleva al destino marcado. */
export const esDestino = (href: string | null, destino: string | null): boolean => href !== null && destino !== null && camino(href) === destino

/** Si alguno de los ítems (o sus hijos) lleva al destino marcado. */
export function contieneDestino(items: NavItem[], destino: string | null): boolean {
  return destino !== null && items.some((i) => esDestino(destinoDeItem(i), destino) || contieneDestino(i.children, destino))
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
