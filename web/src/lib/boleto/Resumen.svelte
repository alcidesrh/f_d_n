<script lang="ts">
  /** Una línea con el boleto: asiento, id, precio y el viaje. */
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'

  let { boleto: b }: { boleto: BoletoFila } = $props()
</script>

<div class="rounded-md border border-linea px-3 py-2">
  <div class="flex items-baseline justify-between gap-2">
    <span><span class="letrero text-lg font-bold">{b.asiento}</span> <span class="text-tinta-2">boleto {b.id}</span></span>
    <span class="tabular-nums">{b.precio?.texto ?? '—'}</span>
  </div>
  <div class="text-sm text-tinta-3">{[b.sube && b.baja ? `${b.sube} → ${b.baja}` : null, `${fecha(b.fecha)} ${hora(b.fecha)}`, b.clienteBoleto?.nombre ?? 'sin pasajero'].filter(Boolean).join(', ')}</div>
</div>
