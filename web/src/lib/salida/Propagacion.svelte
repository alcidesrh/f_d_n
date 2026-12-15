<script lang="ts">
  /**
   * La casilla para llevar una operación a las salidas futuras idénticas (misma
   * empresa, ruta, bus y hora) que siguen programadas. Avisa antes cuántas
   * tienen asientos y no se tocarán.
   */
  import { fetchPropagacion } from './api.ts'
  import { soloFecha } from './formato.ts'
  import type { Propagacion } from '#lib/dominio/salida/types.ts'

  let { salidaId, verbo, etiqueta, propagar = $bindable(false) }: { salidaId: number; verbo: string; etiqueta?: string; propagar?: boolean } = $props()
  let info = $state<Propagacion | null>(null)

  $effect(() => {
    const id = salidaId
    info = null
    propagar = false
    fetchPropagacion(id)
      .then((r) => (info = r))
      .catch(() => (info = { salida: { id, fecha: '', ruta: '', bus: null }, vendidos: 0, identicas: 0, identicasConAsientos: 0, ultima: null }))
  })
</script>

{#if !info}
  <div class="h-10 animate-pulse rounded-md bg-realce"></div>
{:else}
  <div class="flex flex-col gap-2">
    {#if info.vendidos}
      <p class="rounded-md bg-ambar-suave px-3 py-2 text-sm text-tinta">Esta salida tiene {info.vendidos} {info.vendidos === 1 ? 'asiento vendido o apartado' : 'asientos vendidos o apartados'}, así que no se {verbo}. Reasígnalos o anúlalos en la venta primero.</p>
    {/if}
    {#if !info.identicas}
      <p class="text-sm text-tinta-3">No hay salidas futuras idénticas a esta.</p>
    {:else}
      <label class="flex items-start gap-2.5 text-sm">
        <input type="checkbox" class="mt-0.5 size-4 accent-[var(--jade)]" bind:checked={propagar} />
        <span>
          <span class="font-medium">{etiqueta ?? `También las futuras idénticas`} ({info.identicas} {info.identicas === 1 ? 'salida' : 'salidas'})</span>
          <span class="block text-tinta-3">Las de la misma empresa, ruta, bus y hora{info.ultima ? `, hasta el ${soloFecha(info.ultima)}` : ''}.</span>
          {#if propagar && info.identicasConAsientos}<span class="mt-1 block text-ambar">{info.identicasConAsientos} de ellas tienen asientos vendidos y quedarán como están.</span>{/if}
        </span>
      </label>
    {/if}
  </div>
{/if}
