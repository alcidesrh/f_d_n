/**
 * Formas de los parámetros de las rutas (SvelteKit 3: `defineParams`, cada uno
 * devuelve el valor si encaja o `undefined` si no).
 */
import { defineParams } from '@sveltejs/kit/params'
import { esIdioma } from '#lib/i18n/idiomas.ts'

export const params = defineParams({
  /** Uno de los cinco idiomas de la página: /pagina/es, /pagina/en… */
  idioma: (param: string) => (esIdioma(param) ? param : undefined),
  /** Un número entero positivo (el id de un viaje en Mis compras). */
  entero: (param: string) => (/^[1-9]\d*$/.test(param) ? param : undefined),
})
