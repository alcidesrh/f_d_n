<script lang="ts">
  /** Qué significa cada color del croquis, con cuántos asientos hay de cada uno. */
  import type { EstadoAsiento } from '#lib/dominio/croquis/types.ts'
  import { NOMBRE_ESTADO } from './Croquis.svelte'
  import Persona from './Persona.svelte'
  import './asientos.css'

  let { estados, conteos = {}, tablero = false }: {
    estados: EstadoAsiento[]
    conteos?: Partial<Record<EstadoAsiento, number>>
    /** Como el croquis de tablero: los ocupados con alguien sentado. */
    tablero?: boolean
  } = $props()
  const conPersona = (e: EstadoAsiento) => tablero && e !== 'disponible' && e !== 'bloqueado'
  const NOMBRE: Partial<Record<EstadoAsiento, string>> = { ...NOMBRE_ESTADO, ocupado: 'Taquilla', 'ocupado-web': 'Página web', 'ocupado-agencia': 'Agencia', reservado: 'Apartado', disponible: 'Libre', cortesia: 'Cortesía', voucher: 'Voucher' }
  const visibles = $derived(estados.filter((e) => e === 'disponible' || (conteos[e] ?? 0) > 0 || !Object.keys(conteos).length))
</script>

<ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-tinta-2">
  {#each visibles as e (e)}
    <li class="flex items-center gap-1.5">
      <span class="asiento t-{e} size-4! rounded-[4px]! text-[0px]" class:con-persona={conPersona(e)} aria-hidden="true">{#if conPersona(e)}<Persona />{/if}</span>
      {NOMBRE[e]}
      {#if conteos[e] != null}<span class="font-semibold tabular-nums text-tinta">{conteos[e]}</span>{/if}
    </li>
  {/each}
</ul>
