<script lang="ts">
  /**
   * El boleto de una venta, en pantalla. En el teléfono un PDF no se abre
   * dentro de la app: se muestra lo que lleva (viaje, asientos, pasajero y
   * total). Para tenerlo en PDF se envía por correo.
   */
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import type { Comprobante } from '#lib/dominio/venta/types.ts'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { errorVenta, fetchComprobante } from '#lib/venta/api.ts'

  let { venta, oncerrar }: { venta: number; oncerrar: () => void } = $props()

  let c = $state.raw<Comprobante | null>(null)
  let error = $state('')

  $effect(() => {
    const id = venta
    c = null
    error = ''
    fetchComprobante(id).then(
      (r) => id === venta && (c = r),
      (e) => id === venta && (error = errorVenta(e)?.error ?? 'No se pudo cargar el boleto.'),
    )
  })

  const ESTADOS: Record<string, string> = { anulado: 'anulado', reasignado: 'reasignado', cancelado: 'cancelado' }
</script>

<Dialogo bind:abierto={() => true, (a) => !a && oncerrar()} titulo={`Boleto de la venta #${venta}`} ancho="sm">
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !c}
    <div class="h-56 animate-pulse rounded-lg bg-realce"></div>
  {:else}
    <div class="overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto">
      <div class="flex items-end justify-between gap-3 px-4 pt-4 pb-3">
        <span class="min-w-0">
          <span class="block text-xs text-sobre-asfalto/70">{fecha(c.salida?.salidaOrigen)}</span>
          <span class="block truncate font-semibold">{c.origen?.nombre ?? '?'} → {c.destino?.nombre ?? '?'}</span>
        </span>
        <span class="letrero text-3xl font-bold text-jade-asfalto tabular-nums">{hora(c.salida?.salidaOrigen)}</span>
      </div>
      <ul class="border-t border-dashed border-white/20">
        {#each c.boletos as b (b.id)}
          <li class="flex items-center gap-3 border-b border-white/10 px-4 py-2 last:border-b-0 {b.estado !== 'emitido' ? 'opacity-50' : ''}">
            <span class="letrero w-10 text-xl font-bold tabular-nums">{b.asiento}</span>
            <span class="min-w-0 flex-1 truncate text-sm">{b.pasajero ?? c.cliente?.nombre ?? 'Pasajero'}</span>
            {#if b.estado !== 'emitido'}<span class="text-xs text-ambar-asfalto">{ESTADOS[b.estado] ?? b.estado}</span>{/if}
          </li>
        {/each}
      </ul>
    </div>
    <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      <dt class="text-tinta-3">Cliente</dt>
      <dd>{c.cliente?.nombre ?? '—'}</dd>
      <dt class="text-tinta-3">Total</dt>
      <dd class="font-semibold tabular-nums">{c.total.texto}</dd>
      <dt class="text-tinta-3">Vendida</dt>
      <dd>{fecha(c.creada)}, {hora(c.creada)}{c.vendedor ? ` por ${c.vendedor}` : ''}</dd>
    </dl>
  {/if}
</Dialogo>
