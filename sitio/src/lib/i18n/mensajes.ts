/**
 * Los textos de cada idioma se bajan al usarlos: cada visita usa uno solo.
 * En el prerender se cargan todos (uno por página).
 */
import type { Idioma } from './idiomas.ts'
import type { Mensajes } from './traducir.ts'

const CARGAR: Record<Idioma, () => Promise<{ default: Mensajes }>> = {
  es: () => import('./mensajes/es.ts'),
  en: () => import('./mensajes/en.ts'),
  fr: () => import('./mensajes/fr.ts'),
  de: () => import('./mensajes/de.ts'),
  it: () => import('./mensajes/it.ts'),
}

const cargados = new Map<Idioma, Promise<Mensajes>>()

export function cargarMensajes(idioma: Idioma): Promise<Mensajes> {
  let p = cargados.get(idioma)
  if (!p) {
    p = CARGAR[idioma]().then((m) => m.default)
    p.catch(() => cargados.delete(idioma))
    cargados.set(idioma, p)
  }
  return p
}
