<script lang="ts">
  /**
   * Las salidas del piloto: el mes con los días en que tiene salida marcados y,
   * las del día elegido (de piloto o de copiloto del bus). Primero las del
   * día, que es lo que se mira de un vistazo antes de salir; debajo, el mes. Lo asignado
   * cambia sin avisar a esta pantalla: se vuelve a pedir cada 5 minutos y al
   * volver a la app.
   */
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { aDia, ESTADOS, horaGuatemala, porDia, rangoDelMes } from '#lib/dominio/piloto/calendario.ts'
  import type { SalidaPiloto } from '#lib/dominio/piloto/tipos.ts'
  import { fetchSalidasPiloto } from '#lib/piloto/api.ts'
  import Icono from '#lib/ui/Icono.svelte'

  const hoy = new Date()
  let elegido = $state(aDia(hoy))
  let mes = $state({ anio: hoy.getFullYear(), mes: hoy.getMonth() })
  let salidas = $state.raw<SalidaPiloto[]>([])
  let cargando = $state(true)
  let error = $state('')

  const dias = $derived(porDia(salidas))
  const delDia = $derived(dias.get(elegido) ?? [])
  const nombreMes = $derived(new Intl.DateTimeFormat('es-GT', { month: 'long', year: 'numeric' }).format(new Date(mes.anio, mes.mes, 1)))
  const tituloDia = $derived(new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${elegido}T12:00:00`)))

  /** Las celdas del mes, con huecos al inicio para que el día 1 caiga en su día de la semana (domingo primero). */
  const celdas = $derived.by(() => {
    const primero = new Date(mes.anio, mes.mes, 1).getDay()
    const total = new Date(mes.anio, mes.mes + 1, 0).getDate()
    return [...Array(primero).fill(null), ...Array.from({ length: total }, (_, i) => aDia(new Date(mes.anio, mes.mes, i + 1)))] as (string | null)[]
  })
  const SEMANA = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
  const NOMBRES_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

  function moverMes(delta: number) {
    const d = new Date(mes.anio, mes.mes + delta, 1)
    mes = { anio: d.getFullYear(), mes: d.getMonth() }
    elegido = d.getFullYear() === hoy.getFullYear() && d.getMonth() === hoy.getMonth() ? aDia(hoy) : aDia(d)
  }

  function irAHoy() {
    mes = { anio: hoy.getFullYear(), mes: hoy.getMonth() }
    elegido = aDia(hoy)
  }

  let pedido = 0
  async function cargar(m: { anio: number; mes: number }, silencioso = false) {
    const n = ++pedido
    const { desde, hasta } = rangoDelMes(m.anio, m.mes)
    if (!silencioso) cargando = true
    try {
      const r = await fetchSalidasPiloto(desde, hasta, silencioso)
      if (n !== pedido) return
      salidas = r.salidas
      error = ''
    } catch (e) {
      if (n === pedido && !silencioso) error = textoDeError(e) || 'No se pudieron cargar sus salidas.'
    } finally {
      if (n === pedido) cargando = false
    }
  }

  $effect(() => {
    const m = { anio: mes.anio, mes: mes.mes }
    untrack(() => void cargar(m))
  })

  onMount(() => {
    const intervalo = setInterval(() => void cargar(mes, true), 5 * 60_000)
    const alVolver = () => document.visibilityState === 'visible' && void cargar(mes, true)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(intervalo)
      document.removeEventListener('visibilitychange', alVolver)
    }
  })

  const tonoEstado: Record<SalidaPiloto['estado'], string> = {
    programada: 'bg-realce text-tinta-2',
    abordando: 'bg-ambar-suave text-ambar',
    iniciada: 'bg-jade-suave text-jade',
    finalizada: 'bg-realce text-tinta-3',
    cancelada: 'bg-rojo-suave text-rojo',
  }
</script>

<div class="flex flex-col gap-5">
  <section class="flex flex-col gap-2" aria-live="polite">
    <h2 class="text-lg font-semibold first-letter:uppercase">{tituloDia}</h2>
    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
    {:else if cargando && !salidas.length}
      <div class="h-20 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if !delDia.length}
      <p class="rounded-lg border border-dashed border-linea-2 px-4 py-6 text-center text-sm text-tinta-3">No tiene salidas este día.</p>
    {:else}
      <ol class="flex flex-col gap-2">
        {#each delDia as s (s.id)}
          {@const anulada = s.estado === 'cancelada'}
          <li class="flex min-h-16 items-center gap-4 rounded-lg border border-linea bg-papel p-3 {anulada ? 'opacity-70' : ''}">
            <span class="letrero w-24 flex-none text-3xl font-bold tabular-nums {anulada ? 'line-through' : ''}">{horaGuatemala(s.fecha)}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium {anulada ? 'line-through' : ''}">{s.origen ?? '?'} a {s.destino ?? '?'}</span>
              <span class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-2">
                <span>Bus {s.bus ?? 'sin asignar'}</span>
                {#if s.copiloto}<span class="rounded bg-realce px-1.5 text-xs">De copiloto</span>{/if}
                <span class="rounded px-1.5 text-xs font-medium {tonoEstado[s.estado]}">{ESTADOS[s.estado]}</span>
              </span>
            </span>
          </li>
        {/each}
      </ol>
    {/if}
  </section>

  <section class="rounded-lg border border-linea bg-papel p-3" aria-label="Calendario">
    <div class="mb-2 flex items-center gap-1">
      <h2 class="flex-1 pl-1 font-semibold first-letter:uppercase">{nombreMes}</h2>
      {#if mes.anio !== hoy.getFullYear() || mes.mes !== hoy.getMonth() || elegido !== aDia(hoy)}
        <button type="button" class="h-12 rounded-md px-3 font-medium text-jade hover:bg-realce" onclick={irAHoy}>Hoy</button>
      {/if}
      <button type="button" class="grid size-12 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Mes anterior" onclick={() => moverMes(-1)}><Icono nombre="chevron-left" /></button>
      <button type="button" class="grid size-12 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Mes siguiente" onclick={() => moverMes(1)}><Icono nombre="chevron-right" /></button>
    </div>
    <div class="grid grid-cols-7 text-center" role="grid" aria-busy={cargando}>
      {#each SEMANA as d, i (i)}<span class="pb-1 text-xs text-tinta-3" role="columnheader" aria-label={NOMBRES_SEMANA[i]}>{d}</span>{/each}
      {#each celdas as dia, i (dia ?? `hueco-${i}`)}
        {#if dia}
          {@const n = dias.get(dia)?.length ?? 0}
          {@const sel = dia === elegido}
          <button
            type="button"
            class="relative mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-md text-sm tabular-nums transition-colors {sel ? 'bg-asfalto font-semibold text-anden' : n ? 'font-semibold hover:bg-realce' : 'text-tinta-2 hover:bg-realce'} {dia === aDia(hoy) && !sel ? 'ring-1 ring-jade ring-inset' : ''}"
            aria-pressed={sel}
            aria-label="{Number(dia.slice(8))}{n ? `, ${n} ${n === 1 ? 'salida' : 'salidas'}` : ''}"
            onclick={() => (elegido = dia)}>
            {Number(dia.slice(8))}
            {#if n}<span class="absolute bottom-1 size-1.5 rounded-full {sel ? 'bg-jade-asfalto' : 'bg-jade'}" aria-hidden="true"></span>{/if}
          </button>
        {:else}
          <span></span>
        {/if}
      {/each}
    </div>
  </section>

</div>
