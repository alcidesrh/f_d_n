<script lang="ts">
  /**
   * El día de salida: las flechas pasan al día anterior o siguiente, y el
   * día del centro abre un calendario para elegir cualquiera. Los días y su
   * fecha van en `AAAA-MM-DD`, como la API.
   */
  import { parseDate } from '@internationalized/date'
  import { Calendar, Popover } from 'bits-ui'
  import Icono from '#lib/ui/Icono.svelte'

  let { valor, etiqueta, anterior, siguiente, onmover, oncambio }: {
    valor: string
    /** Lo que muestra el centro: «Hoy, lun 14 dic». */
    etiqueta: string
    /** Títulos de las flechas (el día al que llevan). */
    anterior: string
    siguiente: string
    onmover: (delta: number) => void
    oncambio: (iso: string) => void
  } = $props()

  let abierto = $state(false)
  const seleccion = $derived(parseDate(valor))
  const boton = 'grid w-10 place-items-center text-tinta-2 hover:bg-realce'
</script>

<div class="flex h-10 items-stretch overflow-hidden rounded-md border border-linea-2 bg-papel">
  <button type="button" class={boton} aria-label="Día anterior: {anterior}" title={anterior} onclick={() => onmover(-1)}><Icono nombre="chevron-left" /></button>

  <Popover.Root bind:open={abierto}>
    <Popover.Trigger class="flex min-w-44 items-center justify-center gap-2 border-x border-linea px-3 font-semibold hover:bg-realce" aria-label="Elegir el día, {etiqueta}">
      <span class="first-letter:uppercase">{etiqueta}</span>
      <Icono nombre="calendar-month-outline" tam={18} class="text-tinta-2" />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content sideOffset={6} align="start" collisionPadding={12} class="z-50 rounded-lg border border-linea-2 bg-papel p-3 shadow-xl">
        <Calendar.Root
          type="single"
          value={seleccion}
          placeholder={seleccion}
          locale="es-GT"
          weekdayFormat="short"
          weekStartsOn={1}
          fixedWeeks
          onValueChange={(d) => {
            if (!d) return
            abierto = false
            oncambio(d.toString())
          }}>
          {#snippet children({ months, weekdays })}
            <Calendar.Header class="mb-2 flex items-center justify-between gap-2">
              <Calendar.PrevButton class={boton}><Icono nombre="chevron-left" /></Calendar.PrevButton>
              <Calendar.Heading class="text-center font-semibold first-letter:uppercase" />
              <Calendar.NextButton class={boton}><Icono nombre="chevron-right" /></Calendar.NextButton>
            </Calendar.Header>
            {#each months as mes}
              <Calendar.Grid class="w-full border-separate border-spacing-0.5">
                <Calendar.GridHead>
                  <Calendar.GridRow>
                    {#each weekdays as dia}
                      <Calendar.HeadCell class="w-9 pb-1 text-center text-xs font-semibold text-tinta-3 capitalize">{dia.replace('.', '').slice(0, 2)}</Calendar.HeadCell>
                    {/each}
                  </Calendar.GridRow>
                </Calendar.GridHead>
                <Calendar.GridBody>
                  {#each mes.weeks as semana}
                    <Calendar.GridRow>
                      {#each semana as fecha}
                        <Calendar.Cell date={fecha} month={mes.value} class="p-0">
                          <Calendar.Day class="grid size-9 place-items-center rounded-md text-sm tabular-nums hover:bg-realce data-outside-month:text-tinta-3 data-selected:bg-jade data-selected:font-semibold data-selected:text-sobre-jade data-today:font-bold data-disabled:opacity-40">
                            {fecha.day}
                          </Calendar.Day>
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

  <button type="button" class={boton} aria-label="Día siguiente: {siguiente}" title={siguiente} onclick={() => onmover(1)}><Icono nombre="chevron-right" /></button>
</div>
