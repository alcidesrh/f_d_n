import { env } from 'node:process'
import type { EstacionDirectorio } from '#lib/dominio/api.ts'
import { IDIOMAS } from '#lib/i18n/idiomas.ts'

/**
 * Directorio de estaciones en el HTML prerenderizado, para que los buscadores
 * lo lean. Si el backend no responde al compilar, la página sale vacía y el
 * navegador lo pide al abrirla (siempre se refresca al montar).
 */
export const prerender = true
export const entries = () => IDIOMAS.map((idioma) => ({ idioma }))

export async function load({ fetch }) {
  const backend = env.PAGINA_BACKEND ?? 'https://localhost'
  try {
    const res = await fetch(`${backend}/api/publico/estaciones/directorio`, { signal: AbortSignal.timeout(4000) })
    return { directorio: res.ok ? ((await res.json()) as EstacionDirectorio[]) : null }
  } catch {
    return { directorio: null }
  }
}
