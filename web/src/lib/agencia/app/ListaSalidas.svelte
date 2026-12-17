<script lang="ts">
  /**
   * Las salidas del día, como el tablero de un andén: hora, ruta con los
   * nombres de las estaciones, asientos libres y precio desde. Sin bus,
   * empresa ni estado interno. Las que no se venden (salió, llena, sin
   * tarifa) se ven apagadas y no se eligen.
   */
  import { onMount } from 'svelte'
  import { estadoFila, horaDeSalida, libres, nombreRuta, precioDesde, type EstadoFila } from '#lib/dominio/agencia/app-venta.ts'
  import { hora } from '#lib/dominio/venta/modelo.ts'
  import type { SalidaResumen } from '#lib/dominio/venta/types.ts'

  let {
    salidas,
    cargando = false,
    elegida = null,
    vacio = 'No hay salidas para este día.',
    onelegir,
  }: { salidas: readonly SalidaResumen[]; cargando?: boolean; elegida?: number | null; vacio?: string; onelegir: (s: SalidaResumen) => void } = $props()

  let ahora = $state(Date.now())
  onMount(() => {
    const reloj = setInterval(() => (ahora = Date.now()), 60_000)
    return () => clearInterval(reloj)
  })

  const TEXTOS: Record<Exclude<EstadoFila, 'disponible'>, string> = { salio: 'Ya salió', llena: 'Llena', 'sin-tarifa': 'Sin tarifa' }

  function detalle(s: SalidaResumen, e: EstadoFila): string {
    if (e !== 'disponible') return TEXTOS[e]
    const n = libres(s)
    return n === null ? '' : n === 1 ? '1 libre' : `${n} libres`
  }
</script>

{#if cargando && !salidas.length}
  <div class="flex flex-col gap-px overflow-hidden rounded-lg bg-asfalto" aria-busy="true">
    {#each { length: 5 } as _, i (i)}<div class="h-[4.5rem] animate-pulse bg-white/5"></div>{/each}
  </div>
{:else if !salidas.length}
  <p class="rounded-lg border border-dashed border-linea-2 py-12 text-center text-sm text-tinta-2">{vacio}</p>
{:else}
  <ul class="overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto" aria-label="Salidas">
    {#each salidas as s (s.id)}
      {@const e = estadoFila(s, ahora)}
      {@const precio = precioDesde(s)}
      <li class="border-b border-white/10 last:border-b-0">
        <button
          type="button"
          class="relative grid min-h-[4.5rem] w-full grid-cols-[5.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-white/5 enabled:active:bg-white/10 disabled:opacity-45 {s.id === elegida ? 'bg-white/10 shadow-[inset_3px_0_0_var(--color-jade-asfalto)]' : ''}"
          disabled={e !== 'disponible'}
          onclick={() => onelegir(s)}>
          <span class="letrero text-3xl font-bold tabular-nums">{hora(horaDeSalida(s))}</span>
          <span class="flex min-w-0 flex-col">
            <span class="truncate font-medium">{nombreRuta(s.ruta)}</span>
            <span class="text-sm {e === 'disponible' ? 'text-jade-asfalto' : e === 'llena' ? 'text-ambar-asfalto' : 'text-sobre-asfalto/60'}">{detalle(s, e)}</span>
          </span>
          <span class="text-right">
            {#if precio && e === 'disponible'}
              <span class="block text-[0.7rem] text-sobre-asfalto/60">desde</span>
              <span class="text-base font-semibold tabular-nums">{precio.texto}</span>
            {/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
