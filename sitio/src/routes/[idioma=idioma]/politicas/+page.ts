import { IDIOMAS } from '#lib/i18n/idiomas.ts'

/** Página informativa: se prerenderiza en cada idioma (SEO). */
export const prerender = true
export const entries = () => IDIOMAS.map((idioma) => ({ idioma }))
