/** Lo que se lee de los avisos del piloto (ADR-085). */

/** La ruta de un enlace a esta misma app (`https://servidor/piloto/salidas` → `/piloto/salidas`), o null si es de afuera. */
export function enlaceInterno(url: string, origen: string): string | null {
  try {
    const u = new URL(url)
    return u.origin === origen ? `${u.pathname}${u.search}${u.hash}` : null
  } catch {
    return null
  }
}
