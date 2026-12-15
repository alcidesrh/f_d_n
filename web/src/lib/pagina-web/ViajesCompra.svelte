<script lang="ts">
  /** Los viajes de una compra en línea (ida y, si hay, regreso): el trayecto y, debajo, el día, la hora y los asientos. */
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { compra }: { compra: CompraWeb } = $props()
  const cuando = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
</script>

<ul class="flex flex-col gap-1.5 text-sm">
  {#each compra.ventas as v, i (v.id)}
    <li class="min-w-0">
      <p class="flex items-center gap-1.5">
        {#if compra.ventas.length > 1}<span class="w-12 shrink-0 text-xs text-tinta-3">{i === 0 ? 'Ida' : 'Regreso'}</span>{/if}
        <span class="truncate font-medium">{v.origen} a {v.destino}</span>
        {#if v.facturacion === 'pendiente'}<span title="Factura pendiente" class="text-ambar"><Icono nombre="warning-outline" tam={16} /></span>{/if}
      </p>
      <p class="text-xs text-tinta-3 {compra.ventas.length > 1 ? 'pl-[3.375rem]' : ''}">{cuando(v.salida)}, asientos {v.asientos}</p>
    </li>
  {:else}
    <li class="text-tinta-3">Sin venta registrada</li>
  {/each}
</ul>
