<script lang="ts">
  /** Etiqueta, control y ayuda o error debajo. El control va en `children`. */
  import type { Snippet } from 'svelte'

  let { etiqueta, para, ayuda, error, children, class: clase = '' }: { etiqueta: string; para?: string; ayuda?: string; error?: string | null; children: Snippet; class?: string } = $props()
</script>

<div class="flex flex-col gap-1.5 {clase}">
  <label for={para} class="text-sm font-medium text-tinta-2">{etiqueta}</label>
  {@render children()}
  {#if error}
    <p class="text-sm text-rojo">{error}</p>
  {:else if ayuda}
    <p class="text-sm text-tinta-3">{ayuda}</p>
  {/if}
</div>
