/**
 * La apariencia guardada en la cuenta (`GET /me/cuenta` → `apariencia`,
 * `PUT /me/apariencia`). Es un objeto libre que comparte con el frontend
 * anterior: este guarda su modo en `modoWeb` y deja intactas las demás claves,
 * así ninguno borra lo del otro mientras convivan.
 */
export type Modo = 'claro' | 'oscuro' | 'sistema'

export const MODOS: readonly Modo[] = ['claro', 'oscuro', 'sistema']
const CLAVE = 'modoWeb'

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * El modo que la cuenta trae para este frontend. Sin el suyo, un oscuro
 * elegido en el anterior también vale; si no, nada (queda el de este equipo).
 */
export function modoDeLaCuenta(remota: unknown): Modo | null {
  if (!esObjeto(remota)) return null
  const propio = remota[CLAVE]
  if (typeof propio === 'string' && (MODOS as readonly string[]).includes(propio)) return propio as Modo
  return remota.modo === 'dark' ? 'oscuro' : null
}

/** Lo que se manda a la cuenta: lo que ya tenía, con el modo de este frontend. */
export function conModo(remota: unknown, modo: Modo): Record<string, unknown> {
  return { ...(esObjeto(remota) ? remota : {}), [CLAVE]: modo }
}
