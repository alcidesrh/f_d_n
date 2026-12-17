<script lang="ts">
  /**
   * Las cifras del periodo contra el anterior, como un letrero de andén:
   * cuatro grandes (lo que más se mira) y, debajo, las que cuestan dinero.
   * Las tasas se comparan en puntos; en anulados y no presentados, bajar es bueno.
   */
  import { dinero, numero, porciento, rango, variacion } from '#lib/dominio/tablero/formato.ts'
  import type { Tablero } from '#lib/dominio/tablero/types.ts'
  import Variacion from './Variacion.svelte'

  let { tablero: t }: { tablero: Tablero } = $props()
  const k = $derived(t.kpis)
  const grandes = $derived([
    { titulo: 'Ingresos', valor: dinero(k.ingresos.actual, true), completo: dinero(k.ingresos.actual), v: variacion(k.ingresos.actual, k.ingresos.anterior) },
    { titulo: 'Boletos vendidos', valor: numero(k.boletos.actual), v: variacion(k.boletos.actual, k.boletos.anterior) },
    { titulo: 'Ocupación', valor: porciento(k.ocupacion.actual), v: variacion(k.ocupacion.actual, k.ocupacion.anterior, { puntos: true }) },
    { titulo: 'Ingreso por salida', valor: dinero(k.ingresoPorSalida.actual, true), completo: dinero(k.ingresoPorSalida.actual), v: variacion(k.ingresoPorSalida.actual, k.ingresoPorSalida.anterior) },
  ])
  const chicas = $derived([
    { titulo: 'Boleto promedio', valor: dinero(k.ticketPromedio.actual), v: variacion(k.ticketPromedio.actual, k.ticketPromedio.anterior) },
    { titulo: 'Salidas', valor: numero(k.salidas.actual), extra: k.salidasCanceladas.actual ? `${numero(k.salidasCanceladas.actual)} canceladas` : null, v: variacion(k.salidas.actual, k.salidas.anterior) },
    { titulo: 'Anulados', valor: numero(k.anulados.actual), extra: `${porciento(k.tasaAnulacion.actual, 1)}, ${dinero(k.montoAnulado.actual, true)}`, v: variacion(k.tasaAnulacion.actual, k.tasaAnulacion.anterior, { puntos: true, inverso: true }) },
    { titulo: 'No se presentaron', valor: porciento(k.tasaNoPresentados.actual, 1), v: variacion(k.tasaNoPresentados.actual, k.tasaNoPresentados.anterior, { puntos: true, inverso: true }) },
    { titulo: 'Cortesías', valor: numero(k.cortesias.actual), extra: k.valorCortesias.actual ? dinero(k.valorCortesias.actual, true) : null, v: variacion(k.cortesias.actual, k.cortesias.anterior, { inverso: true }) },
  ])
</script>

<section aria-label="Cifras del periodo" class="overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto">
  <div class="grid grid-cols-2 @3xl:grid-cols-4">
    {#each grandes as c, i (c.titulo)}
      <div class="flex flex-col gap-1 border-sobre-asfalto/10 px-5 py-4 {i % 2 ? 'border-l' : ''} {i >= 2 ? 'border-t @3xl:border-t-0' : ''} @3xl:border-l @3xl:first:border-l-0">
        <span class="text-sm text-sobre-asfalto/65">{c.titulo}</span>
        <span class="letrero text-4xl leading-none font-bold tabular-nums @5xl:text-5xl" title={c.completo}>{c.valor}</span>
        <Variacion v={c.v} oscuro />
      </div>
    {/each}
  </div>
  <div class="grid grid-cols-2 border-t border-sobre-asfalto/10 bg-black/15 @xl:grid-cols-3 @4xl:grid-cols-5">
    {#each chicas as c (c.titulo)}
      <div class="flex flex-col gap-0.5 px-5 py-3">
        <span class="text-sm text-sobre-asfalto/65">{c.titulo}</span>
        <span class="flex flex-wrap items-baseline gap-x-2">
          <span class="text-lg font-semibold tabular-nums">{c.valor}</span>
          <Variacion v={c.v} oscuro />
        </span>
        {#if c.extra}<span class="text-xs text-sobre-asfalto/55">{c.extra}</span>{/if}
      </div>
    {/each}
  </div>
  <p class="border-t border-sobre-asfalto/10 px-5 py-2 text-xs text-sobre-asfalto/55">{rango(t.periodo.desde, t.periodo.hasta)}, comparado con {rango(t.periodo.anteriorDesde, t.periodo.anteriorHasta)}</p>
</section>
