<script lang="ts">
  /**
   * El texto de un bloque del manual (`partirTexto`): párrafos, viñetas y
   * pasos, con negrita y enlaces a otra entrada o a una página de fuera. Se
   * pinta pieza a pieza como texto, nunca como HTML.
   */
  import { partirTexto, type Pieza } from '#lib/dominio/manual/reglas.ts'

  let { texto }: { texto: string } = $props()
  const parrafos = $derived(partirTexto(texto))
  const enlace = 'text-jade underline decoration-jade/40 underline-offset-2 hover:decoration-jade'
</script>

{#snippet piezas(lista: Pieza[])}{#each lista as p, i (i)}{#if p.negrita}<strong class="font-semibold">{p.texto}</strong>{:else if p.enlace && 'manual' in p.enlace}<a href="/manual/{p.enlace.manual}" class={enlace}>{p.texto}</a>{:else if p.enlace}<a href={p.enlace.url} target="_blank" rel="noopener noreferrer" class={enlace}>{p.texto}</a>{:else}{p.texto}{/if}{/each}{/snippet}

<div class="flex flex-col gap-3">
  {#each parrafos as p, i (i)}
    {#if p.tipo === 'parrafo'}
      <p class="whitespace-pre-line">{@render piezas(p.piezas)}</p>
    {:else if p.tipo === 'pasos'}
      <ol class="flex list-decimal flex-col gap-1.5 pl-5 marker:text-tinta-3">
        {#each p.items as item, j (j)}<li class="pl-1">{@render piezas(item)}</li>{/each}
      </ol>
    {:else}
      <ul class="flex list-disc flex-col gap-1.5 pl-5 marker:text-tinta-3">
        {#each p.items as item, j (j)}<li class="pl-1">{@render piezas(item)}</li>{/each}
      </ul>
    {/if}
  {/each}
</div>
