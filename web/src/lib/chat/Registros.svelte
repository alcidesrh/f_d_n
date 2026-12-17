<script lang="ts">
  /**
   * Registros compartidos en un mensaje. Uno solo se ve como tarjeta; dos o más
   * del mismo tipo van plegados con sus títulos adelantados. Si quien lee no
   * puede verlo o ya no existe, lo dice en lugar de mostrar datos.
   */
  import { agruparAdjuntos, cuerpoTarjeta, tipoTarjeta } from '#lib/dominio/chat/tarjetas.ts'
  import type { Adjunto } from '#lib/dominio/chat/tipos.ts'
  import Ocupacion from '#lib/salida/Ocupacion.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let { adjuntos }: { adjuntos: Adjunto[] } = $props()
  const grupos = $derived(agruparAdjuntos(adjuntos))
  const avance = (lista: Adjunto[]) => lista.map((a) => (a.estado === 'ok' ? (a.datos?.titulo ?? `#${a.id}`) : `#${a.id}`)).join(', ')
</script>

{#snippet tarjeta(a: Adjunto)}
  {@const tipo = tipoTarjeta(a.tipo)}
  <article class="flex min-w-0 flex-col gap-2 rounded-md border border-linea bg-papel p-3 text-left text-sm text-tinta {a.estado === 'ok' ? '' : 'bg-transparent'}">
    <header class="flex items-center gap-2">
      <Icono nombre={tipo.icono} tam={18} class="text-tinta-3" />
      <span class="min-w-0 flex-1 text-xs text-tinta-3">{tipo.nombre} #{a.id}</span>
      {#if a.estado === 'ok'}
        <a href={tipo.destino(a)} class="-my-1 -mr-1 grid size-8 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-jade" aria-label="Abrir {tipo.nombre} {a.id}" title="Abrir">
          <Icono nombre="open-in-new" tam={18} />
        </a>
      {/if}
    </header>
    {#if a.estado === 'sin_acceso'}
      <p class="flex items-center gap-1.5 text-xs text-tinta-3"><Icono nombre="lock-outline" tam={14} />No tienes permiso para ver este registro.</p>
    {:else if a.estado === 'no_existe'}
      <p class="flex items-center gap-1.5 text-xs text-tinta-3"><Icono nombre="block" tam={14} />El registro ya no existe.</p>
    {:else}
      {@const c = cuerpoTarjeta(a)}
      <div class="flex items-start justify-between gap-2">
        <p class="min-w-0 font-semibold leading-snug">{c.titulo}</p>
        {#if c.estado}<span class="flex-none rounded-full bg-realce px-2 py-px text-xs font-semibold text-tinta-2">{c.estado}</span>{/if}
      </div>
      {#if c.filas.length}
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
          {#each c.filas as f (f.etiqueta)}
            <dt class="text-xs leading-5 text-tinta-3">{f.etiqueta}</dt>
            <dd class="truncate first-letter:uppercase">{f.valor}</dd>
          {/each}
        </dl>
      {/if}
      {#if c.ocupacion}<Ocupacion vendidos={c.ocupacion.vendidos} capacidad={c.ocupacion.capacidad} />{/if}
    {/if}
  </article>
{/snippet}

<div class="flex flex-col gap-2">
  {#each grupos as g (g.tipo)}
    {#if g.adjuntos.length === 1}
      {@render tarjeta(g.adjuntos[0]!)}
    {:else}
      {@const tipo = tipoTarjeta(g.tipo)}
      <details class="group overflow-hidden rounded-md border border-linea bg-papel text-sm text-tinta">
        <summary class="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 hover:bg-realce">
          <Icono nombre={tipo.icono} tam={18} class="text-tinta-3" />
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5 font-semibold">{tipo.nombre}<span class="rounded-full bg-realce px-1.5 text-xs tabular-nums text-tinta-2">{g.adjuntos.length}</span></span>
            <span class="block truncate text-xs text-tinta-3">{avance(g.adjuntos)}</span>
          </span>
          <Icono nombre="expand-more" class="text-tinta-3 transition-transform group-open:rotate-180" />
        </summary>
        <div class="flex flex-col gap-2 border-t border-linea bg-anden p-2">
          {#each g.adjuntos as a (`${a.tipo}:${a.id}`)}{@render tarjeta(a)}{/each}
        </div>
      </details>
    {/if}
  {/each}
</div>
