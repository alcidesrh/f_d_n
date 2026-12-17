<script lang="ts">
  /** Términos y condiciones de viaje y de la compra en línea, con su índice. */
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { contenido } from '#lib/i18n/contenido/index.ts'
  import CabeceraPagina from '#lib/marco/CabeceraPagina.svelte'
  import Cabeza from '#lib/marco/Cabeza.svelte'

  const lengua = usarIdioma()
  const c = $derived(contenido(lengua.idioma).politicas)
</script>

<Cabeza pagina="politicas" ruta="politicas" indexable />
<CabeceraPagina titulo={c.titulo} entradilla={c.entradilla} />

<div class="contenedor mt-8 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
  <nav class="hidden lg:block" aria-label={c.titulo}>
    <ol class="sticky top-24 flex flex-col gap-0.5 text-sm">
      {#each c.secciones as s, i (i)}
        <li><a href="#politica-{i}" class="block rounded-lg px-3 py-2 text-grava no-underline hover:bg-flota-suave hover:text-flota">{s.titulo}</a></li>
      {/each}
    </ol>
  </nav>
  <div class="flex flex-col gap-10">
    {#each c.secciones as s, i (i)}
      <section id="politica-{i}" class="prosa">
        <h2 class="mb-3 text-xl font-bold text-flota">{s.titulo}</h2>
        {#each s.parrafos ?? [] as p, j (j)}<p>{p}</p>{/each}
        {#if s.items?.length}
          <ul>{#each s.items as it, j (j)}<li>{it}</li>{/each}</ul>
        {/if}
      </section>
    {/each}
  </div>
</div>
