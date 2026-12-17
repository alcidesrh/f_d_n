/** El idioma del documento sale de la URL (`/pagina/<idioma>/…`): lo usan los lectores de pantalla y los buscadores. */
import type { Handle } from '@sveltejs/kit/hooks'
import { BASE } from '#lib/base.ts'
import { esIdioma, IDIOMA_DEFECTO } from '#lib/i18n/idiomas.ts'

export const handle: Handle = ({ event, resolve }) => {
  const primero = event.url.pathname.slice(BASE.length).split('/')[1] ?? ''
  const idioma = esIdioma(primero) ? primero : IDIOMA_DEFECTO
  return resolve(event, { transformPageChunk: ({ html }) => html.replace('%idioma%', idioma) })
}
