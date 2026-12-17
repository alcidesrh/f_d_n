<script lang="ts">
  /**
   * Un párrafo de la ayuda con sus referencias a otras guías (`[texto](ayuda:id)`).
   * Una referencia solo es enlace si la guía destino es de las que ve esta
   * persona; si no, queda como texto.
   */
  import { partirReferencias } from '#lib/dominio/ayuda/reglas.ts'

  let { texto, visibles }: { texto: string; visibles: ReadonlySet<string> } = $props()
  const trozos = $derived(partirReferencias(texto))
</script>

{#each trozos as t, i (i)}{#if t.guia && visibles.has(t.guia)}<a href="/ayuda/{t.guia}" class="text-jade underline decoration-jade/40 underline-offset-2 hover:decoration-jade">{t.texto}</a>{:else}{t.texto}{/if}{/each}
