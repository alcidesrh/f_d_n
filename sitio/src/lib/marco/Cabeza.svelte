<script lang="ts">
  /**
   * Título, descripción, URL canónica y versiones en cada idioma de la página
   * (ADR-023). `indexable` solo en las páginas públicas; el pago, la compra y
   * Mis compras no se indexan.
   */
  import { head, MARCA, type PaginaSeo } from '#lib/dominio/seo.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'

  let { pagina, ruta = '', indexable = false }: { pagina: PaginaSeo; ruta?: string; indexable?: boolean } = $props()
  const lengua = usarIdioma()
  const h = $derived(head((c) => lengua.tt(c), { idioma: lengua.idioma, pagina, ruta, origen: __ORIGEN__, indexable }))
</script>

<svelte:head>
  <title>{h.titulo}</title>
  {#if h.descripcion}<meta name="description" content={h.descripcion} />{/if}
  {#if !h.indexable}<meta name="robots" content="noindex" />{/if}
  {#if h.indexable}
    <link rel="canonical" href={h.canonica} />
    {#each h.alternas as a (a.idioma)}
      <link rel="alternate" hreflang={a.idioma} href={a.url} />
    {/each}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content={MARCA} />
    <meta property="og:title" content={h.titulo} />
    <meta property="og:description" content={h.descripcion} />
    <meta property="og:url" content={h.canonica} />
    <meta property="og:locale" content={h.idioma} />
  {/if}
</svelte:head>
