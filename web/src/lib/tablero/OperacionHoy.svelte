<script lang="ts">
  /** Lo de hoy: ocupación vendida, boletos por estado (sin la página web) y quién más anuló, reasignó y canceló. */
  import { numero } from '#lib/dominio/tablero/formato.ts'
  import type { EstadoBoleto, EstadoRanking, OperacionHoy } from '#lib/dominio/tablero/types.ts'
  import BarraOcupacion from './BarraOcupacion.svelte'

  let { operacion: o }: { operacion: OperacionHoy } = $props()
  const ESTADOS: { id: EstadoBoleto; nombre: string }[] = [
    { id: 'emitido', nombre: 'Emitidos' },
    { id: 'anulado', nombre: 'Anulados' },
    { id: 'reasignado', nombre: 'Reasignados' },
    { id: 'cancelado', nombre: 'No viajan' },
  ]
  const RANKING: { id: EstadoRanking; verbo: string }[] = [
    { id: 'anulado', verbo: 'Quién más anuló' },
    { id: 'reasignado', verbo: 'Quién más reasignó' },
    { id: 'cancelado', verbo: 'Quién más canceló' },
  ]
</script>

<div class="flex flex-col gap-5">
  <div class="flex flex-col gap-1.5">
    <div class="flex items-baseline justify-between gap-2 text-sm"><span class="text-tinta-2">{numero(o.asientosVendidos)} asientos vendidos para hoy</span></div>
    <BarraOcupacion valor={o.ocupacion} titulo="Ocupación vendida de las salidas de hoy" />
  </div>
  <div>
    <p class="mb-2 text-sm text-tinta-3">Boletos de hoy, sin la página web</p>
    <dl class="grid grid-cols-4 divide-x divide-linea rounded-md border border-linea">
      {#each ESTADOS as e (e.id)}
        <div class="flex flex-col items-center px-2 py-2.5">
          <dd class="letrero text-2xl leading-none font-bold tabular-nums {e.id !== 'emitido' && o.boletos.estados[e.id] ? 'text-tinta' : e.id === 'emitido' ? '' : 'text-tinta-3'}">{numero(o.boletos.estados[e.id])}</dd>
          <dt class="mt-1 text-xs text-tinta-2">{e.nombre}</dt>
        </div>
      {/each}
    </dl>
  </div>
  <div class="grid gap-4 @xl:grid-cols-3">
    {#each RANKING as r (r.id)}
      <div>
        <p class="mb-1 text-sm text-tinta-3">{r.verbo}</p>
        {#if !o.boletos.porEstado[r.id].length}
          <p class="text-sm text-tinta-3">Nadie hoy.</p>
        {:else}
          <ol class="flex flex-col">
            {#each o.boletos.porEstado[r.id] as u (u.id)}
              <li class="flex items-baseline justify-between gap-2 border-b border-dashed border-linea py-1 text-sm last:border-b-0">
                <span class="min-w-0 truncate" title="{u.nombre} ({u.usuario})">{u.nombre}</span>
                <span class="font-semibold tabular-nums">{numero(u.boletos)}</span>
              </li>
            {/each}
          </ol>
        {/if}
      </div>
    {/each}
  </div>
</div>
