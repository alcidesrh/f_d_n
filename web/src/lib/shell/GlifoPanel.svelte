<script lang="ts">
  /** La ventana con la barra como quedaría en ese modo: ancha, angosta o sin barra. */
  import type { ModoPanel } from '#lib/dominio/paneles/modos.ts'

  let { modo, lado }: { modo: ModoPanel; lado: 'izquierda' | 'derecha' } = $props()
  const borde = $derived(modo === 'abierto' ? 9 : modo === 'mini' ? 6.25 : null)
</script>

<svg viewBox="0 0 20 20" class="size-5 fill-none stroke-current" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g transform={lado === 'derecha' ? 'matrix(-1 0 0 1 20 0)' : undefined}>
    <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="3" />
    {#if borde !== null}
      <path d="M{borde} 3.75H5.75a3 3 0 0 0-3 3v6.5a3 3 0 0 0 3 3H{borde}z" class="fill-current stroke-none opacity-30" />
      <path d="M{borde} 3.75v12.5" />
    {/if}
  </g>
</svg>
