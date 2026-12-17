/** Los textos del idioma de la URL, antes de pintar (en el prerender, uno por página). */
import { cargarMensajes } from '#lib/i18n/mensajes.ts'
import type { Idioma } from '#lib/i18n/idiomas.ts'
import type { LayoutLoad } from './$types'

export const load: LayoutLoad = async ({ params }) => {
  const idioma = params.idioma as Idioma
  return { idioma, mensajes: await cargarMensajes(idioma) }
}
