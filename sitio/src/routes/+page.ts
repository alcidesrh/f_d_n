/**
 * `/pagina` sin idioma: el backend ya redirige por `Accept-Language`; aquí
 * (desarrollo, o si llega igual) se usa el elegido antes o el del navegador.
 */
import { redirect } from '@sveltejs/kit'
import { BASE as base } from '#lib/base.ts'
import { idiomaInicial } from '#lib/i18n/idiomas.ts'

export const ssr = false
export const prerender = false

export const load = () => {
  redirect(307, `${base}/${idiomaInicial()}`)
}
