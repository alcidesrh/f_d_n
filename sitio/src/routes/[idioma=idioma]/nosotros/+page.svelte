<script lang="ts">
  /** Quiénes somos: historia, base legal, visión, misión, objetivos y valores. */
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { contenido } from '#lib/i18n/contenido/index.ts'
  import CabeceraPagina from '#lib/marco/CabeceraPagina.svelte'
  import Cabeza from '#lib/marco/Cabeza.svelte'

  const lengua = usarIdioma()
  const c = $derived(contenido(lengua.idioma).nosotros)
</script>

<Cabeza pagina="nosotros" ruta="nosotros" indexable />
<CabeceraPagina titulo={c.titulo} entradilla={c.entradilla} />

<div class="contenedor mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
  <article class="prosa">
    {#each c.historia as p, i (i)}<p>{p}</p>{/each}
  </article>
  <div class="flex flex-col gap-4">
    {#each c.secciones as s (s.titulo)}
      <section class="boleto prosa p-5 text-sm">
        <h2 class="mb-2 text-base font-bold text-flota">{s.titulo}</h2>
        {#each s.parrafos ?? [] as p, i (i)}<p>{p}</p>{/each}
        {#if s.items?.length}
          <ul>{#each s.items as it, i (i)}<li>{it}</li>{/each}</ul>
        {/if}
      </section>
    {/each}
  </div>
</div>
