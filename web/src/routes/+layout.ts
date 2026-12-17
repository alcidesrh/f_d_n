/**
 * La app es una SPA (sin SSR): el guard vive aquí y corre en cada navegación.
 * - Sin sesión, al login recordando a dónde iba; con sesión, el login no se abre.
 * - En las apps de pilotos y agencias, solo sus pantallas y el chat.
 * - Lo que el backend negaría (`puedeEntrar`) no se abre.
 */
import { redirect } from '@sveltejs/kit'
import { acceso } from '#lib/estado/acceso.svelte.ts'
import { sesion } from '#lib/estado/sesion.svelte.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { loginHacia } from '#lib/dominio/redirect.ts'
import { esAppAgencia, esAppPiloto, inicio, rutaDeLaAppAgencia, rutaDeLaAppPiloto } from '#lib/dominio/apps.ts'
import { destino, resolver } from '#lib/pantallas.ts'

export const ssr = false
export const prerender = false
export const trailingSlash = 'never'

sesion.iniciar()

export async function load({ url }) {
  const ruta = url.pathname
  if (ruta === '/configuracion/programador') redirect(307, '/administracion/programador')
  if (ruta === '/salidas' && url.searchParams.get('vista') === 'calendario') {
    const q = new URLSearchParams(url.searchParams)
    q.delete('vista')
    redirect(307, `/salidas/calendario${q.size ? `?${q}` : ''}`)
  }

  const c = resolver(ruta)
  const publica = c?.pantalla.publica === true

  if (!sesion.autenticada && !publica) redirect(307, loginHacia(ruta + url.search))
  if (sesion.autenticada && publica) redirect(307, inicio())
  if (sesion.autenticada && esAppPiloto() && !rutaDeLaAppPiloto(ruta)) redirect(307, '/piloto')
  if (sesion.autenticada && esAppAgencia() && !rutaDeLaAppAgencia(ruta)) redirect(307, '/agencia')

  if (c && sesion.autenticada) {
    await acceso.asegurar()
    if (acceso.cargado && !acceso.puedeEntrar(destino(c))) {
      avisos.aviso('No tienes permiso para abrir esa pantalla.')
      redirect(307, inicio())
    }
  }

  if (typeof document !== 'undefined') document.title = c ? `${c.pantalla.titulo} · FDN` : 'Fuentes del Norte'
  return { pantalla: c?.pantalla ?? null, params: c?.params ?? {} }
}
