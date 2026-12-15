<script lang="ts">
  /**
   * Ocupación media por día de la semana y hora de salida: un solo tono, más
   * oscuro es más lleno; sin color, no hubo salidas. Cada celda dice su
   * detalle al pasar el puntero o al enfocarla.
   */
  import { extremosDemanda, horasDemanda } from '#lib/dominio/tablero/analisis.ts'
  import { DIAS_SEMANA, fechaCorta, numero, porciento } from '#lib/dominio/tablero/formato.ts'
  import type { CeldaDemanda } from '#lib/dominio/tablero/types.ts'

  let { demanda }: { demanda: { desde: string; celdas: CeldaDemanda[] } } = $props()
  const indice = $derived(new Map(demanda.celdas.map((c) => [`${c.dia}-${c.hora}`, c])))
  const horas = $derived(horasDemanda(demanda.celdas))
  const extremos = $derived(extremosDemanda(demanda.celdas))
  const franja = (d: number, h: number) => `${DIAS_SEMANA[d - 1]} ${String(h).padStart(2, '0')}:00`
  let enfocada = $state<string | null>(null)

  function texto(d: number, h: number): string {
    const c = indice.get(`${d}-${h}`)
    if (!c) return `${franja(d, h)}, sin salidas`
    return `${franja(d, h)}: ${porciento(c.ocupacion)} de ocupación, ${c.salidas} ${c.salidas === 1 ? 'salida' : 'salidas'}, ${numero(c.boletos)} boletos`
  }
  const fondo = (c: CeldaDemanda | undefined) => (c && c.ocupacion !== null ? `color-mix(in oklab, var(--jade) ${Math.round(8 + c.ocupacion * 92)}%, var(--papel))` : undefined)
</script>

{#if !demanda.celdas.length}
  <p class="py-6 text-center text-sm text-tinta-3">Todavía no hay salidas para dibujar la demanda.</p>
{:else}
  <div class="flex flex-col gap-3">
    <div class="overflow-x-auto pb-1">
      <div class="grid gap-[2px]" style:grid-template-columns="2.5rem repeat({horas.length}, minmax(1.15rem, 1fr))" role="grid" aria-label="Ocupación por día y hora">
        <span role="presentation"></span>
        {#each horas as h (h)}<span class="text-center text-xs text-tinta-3 tabular-nums" role="columnheader">{h % 3 === 0 ? h : ''}</span>{/each}
        {#each { length: 7 } as _, i (i)}
          {@const d = i + 1}
          <span class="flex items-center text-xs text-tinta-2" role="rowheader">{DIAS_SEMANA[i]}</span>
          {#each horas as h (h)}
            {@const c = indice.get(`${d}-${h}`)}
            <span
              role="gridcell"
              tabindex={c ? 0 : -1}
              aria-label={texto(d, h)}
              title={texto(d, h)}
              class="aspect-square min-h-4 rounded-[3px] outline-offset-1 focus-visible:outline-2 focus-visible:outline-tinta {c ? '' : 'border border-dashed border-linea'}"
              style:background={fondo(c)}
              onfocus={() => (enfocada = texto(d, h))}
              onblur={() => (enfocada = null)}
            ></span>
          {/each}
        {/each}
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-tinta-3">
      <span class="flex items-center gap-2">
        0%<span class="h-2 w-24 rounded-full" style:background="linear-gradient(90deg, color-mix(in oklab, var(--jade) 8%, var(--papel)), var(--jade))" aria-hidden="true"></span>100%
        <span class="ml-2 inline-flex items-center gap-1"><span class="size-3 rounded-[3px] border border-dashed border-linea-2"></span>sin salidas</span>
      </span>
      <span>Desde el {fechaCorta(demanda.desde)}</span>
    </div>
    <p class="min-h-5 text-sm" aria-live="polite">
      {#if enfocada}{enfocada}
      {:else if extremos.llena}
        La franja más llena es {franja(extremos.llena.dia, extremos.llena.hora)}, con {porciento(extremos.llena.ocupacion)}{#if extremos.vacia}; la más vacía, {franja(extremos.vacia.dia, extremos.vacia.hora)}, con {porciento(extremos.vacia.ocupacion)}{/if}.
      {/if}
    </p>
  </div>
{/if}
