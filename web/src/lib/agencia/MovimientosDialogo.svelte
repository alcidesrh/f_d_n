<script lang="ts">
  /** El saldo de una agencia y sus últimos 50 movimientos (depósitos, bonos, ventas, anulaciones y ajustes). */
  import type { EstadoAgencia } from '#lib/dominio/venta/types.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import TablaMovimientos from './TablaMovimientos.svelte'
  import { errorVenta, fetchSaldoAgencia } from '#lib/venta/api.ts'

  let { agencia, pendientes = 0, oncerrar }: { agencia: { id: number; nombre: string }; pendientes?: number; oncerrar: () => void } = $props()

  let estado = $state.raw<EstadoAgencia | null>(null)
  let error = $state('')

  $effect(() => {
    fetchSaldoAgencia(agencia.id).then(
      (r) => (estado = r),
      (x) => (error = errorVenta(x)?.error ?? 'No se pudieron cargar los movimientos.'),
    )
  })
</script>

<Dialogo titulo={agencia.nombre} ancho="xl" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3 rounded-md bg-asfalto px-4 py-3 text-sobre-asfalto">
      <div>
        <p class="text-sm text-sobre-asfalto/70">Saldo disponible</p>
        <p class="letrero text-4xl font-bold tabular-nums">{estado?.saldo.texto ?? '…'}</p>
      </div>
      {#if pendientes}
        <a class="rounded-md border border-ambar-asfalto/60 px-3 py-1.5 text-sm font-medium text-ambar-asfalto hover:bg-white/5" href={enlace('agencia-depositos', {}, { agencia: String(agencia.id), estado: 'registrado' }) ?? undefined}>
          {pendientes} {pendientes === 1 ? 'depósito' : 'depósitos'} por acreditar
        </a>
      {/if}
    </div>

    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
    {:else if !estado}
      <div class="h-48 animate-pulse rounded-md bg-realce"></div>
    {:else if !estado.movimientos.length}
      <p class="py-8 text-center text-sm text-tinta-2">La agencia todavía no tiene movimientos.</p>
    {:else}
      <TablaMovimientos movimientos={estado.movimientos} />
      <p class="text-xs text-tinta-3">Los últimos 50 movimientos.</p>
    {/if}
  </div>
  {#snippet pie()}<Boton variante="quieto" onclick={oncerrar}>Cerrar</Boton>{/snippet}
</Dialogo>
