/**
 * Metadatos de cada página para buscadores (ADR-023): título, descripción,
 * URL canónica y versiones en otros idiomas (`hreflang`). El cliente los
 * escribe con `<svelte:head>` (`Cabeza.svelte`), también en el prerender.
 */
import { IDIOMAS, IDIOMA_DEFECTO, type Idioma } from '#lib/i18n/idiomas.ts'

export type PaginaSeo = 'inicio' | 'servicios' | 'estaciones' | 'nosotros' | 'politicas' | 'contacto' | 'pago' | 'compra' | 'misCompras' | 'cobro'

export interface Head {
  idioma: Idioma
  titulo: string
  descripcion: string
  canonica: string
  alternas: Array<{ idioma: Idioma | 'x-default'; url: string }>
  indexable: boolean
}

export const MARCA = 'Transportes Fuente del Norte'

/** `ruta` sin idioma (`''`, `'servicios'`…) → URL absoluta de la página en `idioma`. */
export const urlPagina = (origen: string, idioma: Idioma, ruta: string) =>
  `${origen.replace(/\/$/, '')}/pagina/${idioma}${ruta ? `/${ruta}` : ''}`

export function head(
  t: (clave: string) => string,
  opciones: { idioma: Idioma; pagina: PaginaSeo; ruta: string; origen: string; indexable: boolean },
): Head {
  const titulo = t(`seo.${opciones.pagina}.titulo`)
  return {
    idioma: opciones.idioma,
    titulo: opciones.pagina === 'inicio' ? `${titulo} | ${MARCA}` : `${titulo} · ${MARCA}`,
    descripcion: t(`seo.${opciones.pagina}.descripcion`),
    canonica: urlPagina(opciones.origen, opciones.idioma, opciones.ruta),
    alternas: [
      ...IDIOMAS.map((i) => ({ idioma: i, url: urlPagina(opciones.origen, i, opciones.ruta) })),
      { idioma: 'x-default' as const, url: urlPagina(opciones.origen, IDIOMA_DEFECTO, opciones.ruta) },
    ],
    indexable: opciones.indexable,
  }
}
