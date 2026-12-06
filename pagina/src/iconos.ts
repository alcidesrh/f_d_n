/**
 * Íconos de Material Symbols que la página no conoce al compilar: los que se
 * eligen en la administración, como el de cada enclave (`Enclave.icon`). Los
 * nombres son los de Iconify, como en el frontend (`garage-door-open`,
 * `storefront-outline`). Sus dibujos van en `virtual:iconos` (`iconosEnGrupos`
 * en `vite.config.ts`), repartidos en grupos que se piden solo cuando se usan.
 * Puro: también lo usa la configuración de Vite al repartirlos.
 */

/** Cuántos grupos: de unos 6 KB con gzip cada uno. */
export const GRUPOS_ICONOS = 128

/** Lo de dentro del `<svg>` de 24×24 de cada ícono de un grupo, por nombre. */
export type GrupoIconos = Record<string, string>

/**
 * Solo la familia Outlined, rellena o de contorno (`-outline`): `-rounded` y
 * `-sharp` se ignoran, igual que en el `<icon>` del frontend.
 */
export function nombreIcono(nombre: string): string {
  return nombre.trim().replace(/-(rounded|sharp)$/, '')
}

/** El grupo de un ícono: el de su símbolo (FNV-1a), así el relleno y el contorno van juntos. */
export function grupoIcono(nombre: string): number {
  const simbolo = nombreIcono(nombre).replace(/-outline$/, '')
  let h = 2166136261
  for (let i = 0; i < simbolo.length; i++) h = Math.imul(h ^ simbolo.charCodeAt(i), 16777619)
  return (h >>> 0) % GRUPOS_ICONOS
}

/**
 * Busca el dibujo de un ícono en su grupo, que se pide una sola vez (si falla,
 * se vuelve a pedir la próxima). Un contorno igual al relleno no viene aparte:
 * se usa el relleno. Nulo si no existe.
 */
export function cargadorIconos(grupos: ReadonlyArray<() => Promise<{ default: GrupoIconos }>>) {
  const pedidos = new Map<number, Promise<GrupoIconos>>()
  return async (nombre: string): Promise<string | null> => {
    const buscado = nombreIcono(nombre)
    const k = grupoIcono(buscado)
    let pedido = pedidos.get(k)
    if (!pedido) {
      pedido = grupos[k]!().then((m) => m.default)
      pedido.catch(() => pedidos.delete(k))
      pedidos.set(k, pedido)
    }
    const grupo = await pedido
    return grupo[buscado] ?? grupo[buscado.replace(/-outline$/, '')] ?? null
  }
}
