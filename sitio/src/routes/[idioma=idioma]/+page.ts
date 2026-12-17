import { IDIOMAS } from '#lib/i18n/idiomas.ts'

/** El inicio se prerenderiza (SEO); la búsqueda y el croquis viven en el navegador. */
export const prerender = true
export const entries = () => IDIOMAS.map((idioma) => ({ idioma }))
