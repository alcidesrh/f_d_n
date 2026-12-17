import { urlPagina } from '#lib/dominio/seo.ts'
import { IDIOMAS, IDIOMA_DEFECTO } from '#lib/i18n/idiomas.ts'

/** Páginas públicas en cada idioma, con sus versiones alternas (hreflang). */
export const prerender = true

const RUTAS = ['', 'servicios', 'estaciones', 'nosotros', 'politicas', 'contacto']

export function GET() {
  const url = (idioma: (typeof IDIOMAS)[number], ruta: string) => urlPagina(__ORIGEN__, idioma, ruta)
  const entradas = IDIOMAS.flatMap((idioma) =>
    RUTAS.map(
      (ruta) => `  <url>
    <loc>${url(idioma, ruta)}</loc>
${IDIOMAS.map((i) => `    <xhtml:link rel="alternate" hreflang="${i}" href="${url(i, ruta)}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${url(IDIOMA_DEFECTO, ruta)}"/>
  </url>`,
    ),
  )
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entradas.join('\n')}
</urlset>
`
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } })
}
