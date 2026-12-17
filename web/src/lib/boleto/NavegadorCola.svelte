<script lang="ts">
  /** Pasa de un boleto a otro de los elegidos: «‹ 2 de 5 ›». */
  import Icono from '#lib/ui/Icono.svelte'

  let { posicion, total, onmover }: { posicion: number; total: number; onmover: (delta: number) => void } = $props()
  const boton = 'grid size-8 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta disabled:opacity-40 disabled:pointer-events-none'
</script>

<div class="mr-auto flex items-center gap-1" role="group" aria-label="Boletos elegidos">
  <button type="button" class={boton} disabled={posicion <= 0} aria-label="Anterior" onclick={() => onmover(-1)}><Icono nombre="chevron-left" /></button>
  <span class="min-w-14 text-center text-sm tabular-nums text-tinta-2">{posicion + 1} de {total}</span>
  <button type="button" class={boton} disabled={posicion >= total - 1} aria-label="Siguiente" onclick={() => onmover(1)}><Icono nombre="chevron-right" /></button>
</div>
