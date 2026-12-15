<script lang="ts">
  /** El saldo de una agencia y sus últimos 50 movimientos (depósitos, bonos, ventas, anulaciones y ajustes). */
  import type { EstadoAgencia, MovimientoAgencia } from '#lib/dominio/venta/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { errorVenta, fetchSaldoAgencia } from '#lib/venta/api.ts'

  let { agencia, pendientes = 0, oncerrar }: { agencia: { id: number; nombre: string }; pendientes?: number; oncerrar: () => void } = $props()

  const TIPOS: Record<MovimientoAgencia['tipo'], string> = { deposito: 'Depósito', bonificacion: 'Bonificación', venta: 'Venta', anulacion: 'Anulación', ajuste: 'Ajuste' }

  let estado = $state.raw<EstadoAgencia | null>(null)
  let error = $state('')

  $effect(() => {
    fetchSaldoAgencia(agencia.id).then(
      (r) => (estado = r),
      (x) => (error = errorVenta(x)?.error ?? 'No se pudieron cargar los movimientos.'),
    )
  })

  const entra = (m: MovimientoAgencia) => m.monto.centavos >= 0
  const detalle = (m: MovimientoAgencia) => [m.venta ? `Venta ${m.venta}` : null, m.referencia, m.observacion].filter(Boolean).join('. ')
</script>

<Dialogo titulo={agencia.nombre} ancho="xl" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3 rounded-md bg-asfalto px-4 py-3 text-[#E4EAEA]">
      <div>
        <p class="text-sm text-[#E4EAEA]/70">Saldo disponible</p>
        <p class="letrero text-4xl font-bold tabular-nums">{estado?.saldo.texto ?? '…'}</p>
      </div>
      {#if pendientes}
        <a class="rounded-md border border-[#F2B33D]/60 px-3 py-1.5 text-sm font-medium text-[#F2B33D] hover:bg-white/5" href={enlace('agencia-depositos', {}, { agencia: String(agencia.id), estado: 'registrado' }) ?? undefined}>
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
      <div class="max-h-[50dvh] overflow-auto rounded-md border border-linea">
        <table class="w-full border-collapse text-sm">
          <thead class="sticky top-0 border-b border-linea bg-papel text-left text-tinta-2">
            <tr>
              <th scope="col" class="px-3 py-2 font-medium">Cuándo</th>
              <th scope="col" class="px-3 py-2 font-medium">Movimiento</th>
              <th scope="col" class="px-3 py-2 text-right font-medium">Monto</th>
              <th scope="col" class="px-3 py-2 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {#each estado.movimientos as m (m.id)}
              <tr class="border-b border-linea align-top last:border-b-0">
                <td class="px-3 py-2 whitespace-nowrap">{fecha(m.fecha)} <span class="text-tinta-3">{hora(m.fecha)}</span></td>
                <td class="px-3 py-2">
                  <div>{TIPOS[m.tipo] ?? m.tipo}{m.usuario ? `, ${m.usuario}` : ''}</div>
                  {#if detalle(m)}<div class="text-xs text-tinta-3">{detalle(m)}</div>{/if}
                </td>
                <td class="px-3 py-2 text-right whitespace-nowrap tabular-nums {entra(m) ? 'text-jade' : 'text-tinta'}">{m.monto.texto}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap text-tinta-2 tabular-nums">{m.saldo.texto}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="text-xs text-tinta-3">Los últimos 50 movimientos.</p>
    {/if}
  </div>
  {#snippet pie()}<Boton variante="quieto" onclick={oncerrar}>Cerrar</Boton>{/snippet}
</Dialogo>
