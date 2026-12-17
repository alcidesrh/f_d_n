/**
 * El idioma de la página en curso para los componentes: lo pone el layout de
 * `[idioma]` (sale de la URL y de sus textos ya cargados) y cada componente lo
 * toma con `usarIdioma()`. Por contexto y no en un módulo: en el prerender se
 * pintan a la vez páginas de varios idiomas.
 */
import { getContext, setContext } from 'svelte'
import { BASE as base } from '#lib/base.ts'
import { REGION, type Idioma } from './idiomas.ts'
import { mensajeDeError, type MensajeError } from '#lib/dominio/errores.ts'
import { buscar, crearTraductor, type Clave, type Mensajes, type Traductor, type Valores } from './traducir.ts'

export interface Lengua {
  readonly idioma: Idioma
  readonly region: string
  readonly t: Traductor
  /** Si existe la clave (para textos que dependen de un código, como los errores). */
  te(clave: string): boolean
  /** `t` con una clave armada en el momento (`errores.${codigo}`); si no existe, la clave tal cual. */
  tt(clave: string, valores?: Valores): string
  /** El mensaje para el cliente de un error de la API. */
  error(e: unknown, valores?: Valores): MensajeError
  /** Ruta de la página en este idioma: `ruta('mis-compras')` → `/pagina/es/mis-compras`. */
  ruta(ruta?: string): string
}

const LLAVE = Symbol('lengua')

export function crearLengua(idioma: Idioma, mensajes: Mensajes): Lengua {
  const t = crearTraductor(mensajes)
  const te = (clave: string) => buscar(mensajes, clave) !== undefined
  const tt = (clave: string, valores?: Valores) => t(clave as Clave, valores)
  return {
    idioma,
    region: REGION[idioma],
    t,
    te,
    tt,
    error: (e, valores) => mensajeDeError(e, (c, v) => tt(c, v as Valores), te, valores),
    ruta: (r = '') => `${base}/${idioma}${r ? `/${r.replace(/^\//, '')}` : ''}`,
  }
}

/** `obtener` devuelve la lengua actual: el layout la cambia al navegar a otro idioma. */
export function ponerLengua(obtener: () => Lengua) {
  setContext(LLAVE, obtener)
}

export function usarIdioma(): Lengua {
  const obtener = getContext<() => Lengua>(LLAVE)
  return {
    get idioma() {
      return obtener().idioma
    },
    get region() {
      return obtener().region
    },
    get t() {
      return obtener().t
    },
    te: (c: string) => obtener().te(c),
    tt: (c: string, v?: Valores) => obtener().tt(c, v),
    error: (e: unknown, v?: Valores) => obtener().error(e, v),
    ruta: (r?: string) => obtener().ruta(r),
  }
}
