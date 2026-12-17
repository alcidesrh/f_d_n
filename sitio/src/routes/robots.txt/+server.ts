/** El pago y la compra no se rastrean; el sitemap lista las páginas públicas. */
export const prerender = true

export const GET = () =>
  new Response(`User-agent: *\nDisallow: /pagina/*/pago\nDisallow: /pagina/*/compra/\nSitemap: ${__ORIGEN__}/pagina/sitemap.xml\n`, {
    headers: { 'Content-Type': 'text/plain' },
  })
