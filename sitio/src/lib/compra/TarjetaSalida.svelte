<script lang="ts">
  /**
   * Una salida como un boleto: a la izquierda las horas (grandes y estrechas,
   * para leerse de un vistazo) con la duración y las paradas; tras la
   * perforación, el precio y «Elegir asientos». Toda la cabecera abre el
   * panel con el croquis (slot), como un acordeón.
   */
  import type { Snippet } from 'svelte'
  import { slide } from 'svelte/transition'
  import { diasEntre, duracion, hora } from '#lib/dominio/modelo.ts'
  import { partesHora } from '#lib/dominio/recorrido.ts'
  import type { Salida } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    s,
    abierta,
    elegida,
    alAlternar,
    children,
  }: {
    s: Salida
    abierta: boolean
    /** Números elegidos aquí, p. ej. «3, 4». */
    elegida: string | null
    alAlternar: () => void
    children: Snippet
  } = $props()

  const lengua = usarIdioma()
  const id = $derived(`salida-${s.id}-${s.trayecto}`)
  const agotada = $derived(s.disponibles <= 0)
  const pocos = $derived(s.disponibles > 0 && s.disponibles <= 5)
  const libres = $derived(s.clases.reduce((n, c) => n + Math.max(0, c.asientos - c.ocupados), 0))
  const precios = $derived([...s.clases].sort((a, b) => a.clase.localeCompare(b.clase)))
  const conClaseB = $derived(precios.some((c) => c.clase === 'B'))
  const sale = $derived(s.salida ? partesHora(s.salida, lengua.region) : null)
  const llega = $derived(s.llegada ? partesHora(s.llegada, lengua.region) : null)
  const dias = $derived(diasEntre(s.salida, s.llegada))
  const tiempo = $derived(duracion(s.salida, s.llegada))
  const quieto = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<article
  class="overflow-hidden rounded-boleto border bg-papel transition-shadow {elegida
    ? 'border-flota shadow-boleto ring-1 ring-flota'
    : abierta
      ? 'border-flota-2 shadow-boleto'
      : 'border-linea hover:shadow-boleto'}"
>
  <h3 class="contents">
    <button
      id="{id}-cab"
      type="button"
      class="grid w-full scroll-mt-24 cursor-pointer grid-cols-1 text-left disabled:cursor-default md:grid-cols-[minmax(0,1fr)_auto]"
      aria-expanded={abierta}
      aria-controls="{id}-panel"
      disabled={agotada}
      onclick={alAlternar}
    >
      <span class="flex min-w-0 flex-col gap-2 p-4 md:p-5 {agotada ? 'opacity-50' : ''}">
        <span class="flex items-end gap-3">
          <span class="leading-none">
            {#if sale}
              <span class="hora text-3xl text-flota">{s.subeEnOrigen ? '' : '≈'}{sale.hora}</span><span class="ml-0.5 text-sm font-medium text-grava">{sale.periodo}</span>
            {:else}
              <span class="hora text-3xl text-grava">—</span>
            {/if}
          </span>
          <span class="mb-2 flex min-w-8 flex-1 items-center gap-1.5 text-grava" aria-hidden="true">
            <span class="size-1.5 rounded-full bg-current"></span>
            <span class="h-0 flex-1 border-t-2 border-dotted border-linea-2"></span>
            <Icono nombre="bus" tam={16} />
            <span class="h-0 flex-1 border-t-2 border-dotted border-linea-2"></span>
            <span class="size-1.5 rounded-full bg-current"></span>
          </span>
          <span class="leading-none">
            {#if llega}
              <span class="hora text-2xl text-tinta">≈{llega.hora}</span><span class="ml-0.5 text-sm font-medium text-grava">{llega.periodo}</span>
              {#if dias > 0}<sup class="ml-0.5 text-xs font-semibold text-naranja-2">{lengua.t('salidas.masDias', dias, { n: dias })}</sup>{/if}
            {:else}
              <span class="hora text-2xl text-grava">—</span>
            {/if}
          </span>
        </span>
        <span class="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-grava">
          {#if tiempo}<span class="cifras">{tiempo}</span>{/if}
          <span>{lengua.t('salidas.paradas', s.paradas, { n: s.paradas })}</span>
          {#if s.empresa}<span>{s.empresa}</span>{/if}
        </span>
        {#if !s.salida}
          <span class="text-xs text-grava">{lengua.t('salidas.sinHora', { origen: s.rutaOrigen ?? '', hora: hora(s.salidaInicio, lengua.region) })}</span>
        {/if}
      </span>

      <span
        class="perforacion-v relative flex items-center justify-between gap-4 border-t-2 border-dashed border-linea px-4 py-3 md:w-56 md:flex-col md:items-end md:justify-center md:border-t-0 md:border-l-2 md:px-5 md:py-5"
      >
        <span class="flex flex-col md:items-end">
          {#if conClaseB}
            {#each precios as c (c.clase)}
              <span class="flex items-baseline gap-2 text-sm">
                <span class="text-grava">{lengua.t(c.clase === 'B' ? 'croquis.plantaBaja' : 'croquis.plantaAlta')}</span>
                <span class="cifras font-semibold">{c.precio.texto}</span>
              </span>
            {/each}
          {:else}
            <span class="text-xs text-grava">{lengua.t('salidas.desde')}</span>
            <span class="cifras text-xl font-bold">{s.desde.texto}</span>
          {/if}
          {#if elegida}
            <span class="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-flota"><Icono nombre="asiento" tam={16} />{elegida}</span>
          {:else if agotada}
            <span class="mt-1 text-sm font-semibold text-alerta">{lengua.t('salidas.agotado')}</span>
          {:else if pocos}
            <span class="mt-1 text-sm font-semibold text-naranja-2">{lengua.t('salidas.libresCupo', libres, { n: libres })}</span>
          {:else}
            <span class="mt-1 text-sm text-grava">{lengua.t('salidas.libresCupo', libres, { n: libres })}</span>
          {/if}
        </span>
        {#if !agotada}
          <span class="btn {abierta ? 'btn-linea' : 'btn-flota'} pointer-events-none shrink-0 text-sm">
            <Icono nombre={abierta ? 'arriba' : 'asiento'} tam={18} />{abierta ? lengua.t('salidas.ocultar') : lengua.t('salidas.elegir')}
          </span>
        {/if}
      </span>
    </button>
  </h3>
  {#if abierta}
    <div
      id="{id}-panel"
      role="region"
      aria-labelledby="{id}-cab"
      class="border-t border-linea bg-cielo/60"
      transition:slide={{ duration: quieto ? 0 : 280 }}
    >
      {@render children()}
    </div>
  {/if}
</article>
