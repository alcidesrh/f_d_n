<script lang="ts">
  /** Movimientos del saldo de una agencia: depósitos, bonos, ventas, anulaciones y ajustes. */
  import type { MovimientoAgencia } from '#lib/dominio/venta/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'

  let { movimientos }: { movimientos: readonly MovimientoAgencia[] } = $props()

  const TIPOS: Record<MovimientoAgencia['tipo'], string> = { deposito: 'Depósito', bonificacion: 'Bonificación', venta: 'Venta', anulacion: 'Anulación', ajuste: 'Ajuste' }
  const entra = (m: MovimientoAgencia) => m.monto.centavos >= 0
  const detalle = (m: MovimientoAgencia) => [m.venta ? `Venta ${m.venta}` : null, m.referencia, m.observacion].filter(Boolean).join('. ')
</script>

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
      {#each movimientos as m (m.id)}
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
