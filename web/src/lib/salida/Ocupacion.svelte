<script lang="ts">
  /** Asientos comprometidos de una salida: el número y una barra delgada, en un solo tono. */
  import { nivel } from '#lib/dominio/salida/calendario.ts'
  import { ocupacionTexto } from './formato.ts'

  let { vendidos, capacidad, anulada = false }: { vendidos: number; capacidad: number | null; anulada?: boolean } = $props()
  const n = $derived(nivel({ vendidos, capacidad }))
  const ancho = $derived(capacidad ? Math.min(100, (vendidos / capacidad) * 100) : 0)
</script>

<span class="flex min-w-24 flex-col gap-1" title={capacidad ? `${vendidos} de ${capacidad} asientos comprometidos` : `${vendidos} asientos comprometidos`}>
  <span class="text-sm tabular-nums {anulada ? 'text-tinta-3' : ''}">
    {ocupacionTexto(vendidos, capacidad)}{#if n === 'llena' && !anulada}<span class="ml-1.5 font-semibold text-tinta">Llena</span>{/if}
  </span>
  {#if capacidad}
    <span class="h-1 w-full overflow-hidden rounded-full bg-linea" aria-hidden="true"><span class="block h-full rounded-full {anulada ? 'bg-tinta-3' : 'bg-jade'}" style:width="{ancho}%"></span></span>
  {/if}
</span>
