<script lang="ts">
  /** Título de las páginas informativas: grande y estrecho, con su entradilla y la perforación debajo. */
  let { titulo, entradilla }: { titulo: string; entradilla?: string } = $props()
</script>

<div class="contenedor pt-10 md:pt-16">
  <h1 class="max-w-3xl text-3xl font-bold text-flota md:text-4xl">{titulo}</h1>
  {#if entradilla}<p class="mt-3 max-w-2xl text-lg text-grava">{entradilla}</p>{/if}
  <div class="mt-8 border-t-2 border-dashed border-linea-2" aria-hidden="true"></div>
</div>
