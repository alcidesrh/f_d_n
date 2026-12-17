<script lang="ts">
  /**
   * La fecha de un sentido: una tira de días para tocar sin abrir nada (casi
   * todos viajan en las próximas dos semanas) y «Otra fecha» con el
   * calendario completo. La venta en línea llega a 120 días; el regreso, desde
   * el día de la ida.
   */
  import { Calendar, Popover } from 'bits-ui'
  import { parseDate } from '@internationalized/date'
  import { tick } from 'svelte'
  import { desdeISO, diaISO, sumarDias } from '#lib/dominio/modelo.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    dia,
    minimo,
    etiqueta,
    alElegir,
  }: {
    /** `AAAA-MM-DD` o null. */
    dia: string | null
    minimo: string
    etiqueta: string
    alElegir: (dia: string) => void
  } = $props()

  const lengua = usarIdioma()
  const DIAS_TIRA = 14
  const hoy = diaISO(new Date())
  const maximo = sumarDias(hoy, 120)
  let tira = $state<HTMLElement | null>(null)
  let calendario = $state(false)

  /** La tira arranca en el mínimo, o unos días antes del elegido si queda lejos. */
  const inicio = $derived(dia && dia > sumarDias(minimo, DIAS_TIRA - 4) ? sumarDias(dia, -3) : minimo)
  const dias = $derived(Array.from({ length: DIAS_TIRA }, (_, i) => sumarDias(inicio, i)).filter((d) => d <= maximo))

  const formato = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lengua.region, opciones)
  const semana = $derived(formato({ weekday: 'short' }))
  const mes = $derived(formato({ month: 'short' }))
  const partes = (d: string) => {
    const f = desdeISO(d)!
    return { semana: d === hoy ? lengua.t('fechas.hoy') : semana.format(f).replace('.', ''), numero: f.getDate(), mes: mes.format(f).replace('.', '') }
  }

  $effect(() => {
    void dia
    void tick().then(() => tira?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }))
  })

  const valor = $derived(dia ? parseDate(dia) : undefined)
  const aFecha = (s: string) => parseDate(s)
</script>

<div class="flex items-stretch gap-2">
  <div bind:this={tira} class="tira flex min-w-0 flex-1 gap-1.5 overflow-x-auto overscroll-x-contain pb-1" role="group" aria-label={etiqueta}>
    {#each dias as d (d)}
      {@const p = partes(d)}
      <button
        type="button"
        class="dia flex w-15 shrink-0 flex-col items-center rounded-xl border py-2 leading-tight transition-colors {d === dia
          ? 'border-flota bg-flota text-papel'
          : 'border-linea-2 bg-papel hover:border-flota-2'}"
        aria-pressed={d === dia}
        aria-label={new Intl.DateTimeFormat(lengua.region, { weekday: 'long', day: 'numeric', month: 'long' }).format(desdeISO(d)!)}
        onclick={() => alElegir(d)}
      >
        <span class="text-xs font-medium first-letter:uppercase {d === dia ? 'text-papel/80' : 'text-grava'}">{p.semana}</span>
        <span class="hora text-xl">{p.numero}</span>
        <span class="text-xs {d === dia ? 'text-papel/80' : 'text-grava'}">{p.mes}</span>
      </button>
    {/each}
  </div>

  <Popover.Root bind:open={calendario}>
    <Popover.Trigger class="flex w-15 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-linea-2 bg-papel text-xs font-medium text-flota hover:border-flota-2" aria-label={lengua.t('fechas.otra')}>
      <Icono nombre="calendario" tam={20} />
      <span class="leading-tight">{lengua.t('fechas.otra')}</span>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content sideOffset={8} align="end" collisionPadding={12} class="z-50 rounded-boleto border border-linea bg-papel p-3 shadow-boleto outline-none">
        <Calendar.Root
          type="single"
          value={valor}
          onValueChange={(v) => {
            if (!v) return
            alElegir(v.toString())
            calendario = false
          }}
          minValue={aFecha(minimo)}
          maxValue={aFecha(maximo)}
          placeholder={valor ?? aFecha(minimo)}
          locale={lengua.region}
          weekdayFormat="short"
          fixedWeeks
        >
          {#snippet children({ months, weekdays })}
            <Calendar.Header class="mb-2 flex items-center justify-between">
              <Calendar.PrevButton class="btn btn-texto size-9 p-0" aria-label="‹"><Icono nombre="izq" /></Calendar.PrevButton>
              <Calendar.Heading class="text-base font-semibold first-letter:uppercase" />
              <Calendar.NextButton class="btn btn-texto size-9 p-0" aria-label="›"><Icono nombre="der" /></Calendar.NextButton>
            </Calendar.Header>
            {#each months as m (m.value.toString())}
              <Calendar.Grid class="border-collapse">
                <Calendar.GridHead>
                  <Calendar.GridRow class="flex">
                    {#each weekdays as w (w)}
                      <Calendar.HeadCell class="w-10 text-center text-xs font-medium text-grava">{w.slice(0, 2)}</Calendar.HeadCell>
                    {/each}
                  </Calendar.GridRow>
                </Calendar.GridHead>
                <Calendar.GridBody>
                  {#each m.weeks as semanaFila, i (i)}
                    <Calendar.GridRow class="flex">
                      {#each semanaFila as fecha (fecha.toString())}
                        <Calendar.Cell date={fecha} month={m.value} class="p-0.5">
                          <Calendar.Day
                            class="cifras grid size-9 place-items-center rounded-lg text-sm hover:bg-flota-suave data-disabled:pointer-events-none data-disabled:text-linea-2 data-outside-month:invisible data-selected:bg-flota data-selected:font-semibold data-selected:text-papel data-today:ring-1 data-today:ring-flota-2"
                          />
                        </Calendar.Cell>
                      {/each}
                    </Calendar.GridRow>
                  {/each}
                </Calendar.GridBody>
              </Calendar.Grid>
            {/each}
          {/snippet}
        </Calendar.Root>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
</div>

<style>
  .tira {
    scrollbar-width: none;
    scroll-snap-type: x proximity;
  }
  .tira::-webkit-scrollbar {
    display: none;
  }
  .dia {
    scroll-snap-align: start;
  }
</style>
