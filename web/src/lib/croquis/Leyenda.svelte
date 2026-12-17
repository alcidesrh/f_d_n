<script lang="ts">
  /** Qué significa cada color del croquis, con cuántos asientos hay de cada uno. */
  import type { EstadoAsiento } from '#lib/dominio/croquis/types.ts'
  import { NOMBRE_ESTADO } from './Croquis.svelte'
  import './asientos.css'

  let { estados, conteos = {} }: { estados: EstadoAsiento[]; conteos?: Partial<Record<EstadoAsiento, number>> } = $props()
  const NOMBRE: Partial<Record<EstadoAsiento, string>> = { ...NOMBRE_ESTADO, ocupado: 'Taquilla', 'ocupado-web': 'Página web', 'ocupado-agencia': 'Agencia', reservado: 'Apartado', disponible: 'Libre', cortesia: 'Cortesía', voucher: 'Voucher' }
  const visibles = $derived(estados.filter((e) => e === 'disponible' || (conteos[e] ?? 0) > 0 || !Object.keys(conteos).length))
</script>

<ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-tinta-2">
  {#each visibles as e (e)}
    <li class="flex items-center gap-1.5">
      <span class="asiento t-{e} size-4! rounded-[4px]! text-[0px]" aria-hidden="true"></span>
      {NOMBRE[e]}
      {#if conteos[e] != null}<span class="font-semibold tabular-nums text-tinta">{conteos[e]}</span>{/if}
    </li>
  {/each}
</ul>
