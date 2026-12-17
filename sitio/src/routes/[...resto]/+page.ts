import { redirect } from '@sveltejs/kit'
import { BASE } from '#lib/base.ts'
import { esIdioma, idiomaInicial } from '#lib/i18n/idiomas.ts'

/**
 * Rutas de la versión anterior de la página (`/compra/:token`, `/cobro/:token`,
 * `/pago`, enlaces de correos ya enviados) y cualquier otra sin idioma: se
 * llevan a su equivalente con idioma, o al inicio.
 */
export const ssr = false
export const prerender = false

export function load({ params }) {
  const partes = params.resto.split('/').filter(Boolean)
  const [primero = '', token] = partes
  if ((primero === 'compra' || primero === 'cobro') && token) redirect(307, `${BASE}/${idiomaInicial()}/${primero}/${token}`)
  if (primero === 'pago') redirect(307, `${BASE}/${idiomaInicial()}/pago`)
  redirect(307, `${BASE}/${esIdioma(primero) ? primero : idiomaInicial()}`)
}
