<script lang="ts">
  /**
   * El calendario de salidas: un día por columna, con el elegido en medio, y
   * una fila por cada hora de salida. Cada ficha dice la ruta en siglas y,
   * con «Ocupación», cuánto lleva vendido; tocarla abre sus acciones. La
   * leyenda de rutas resalta al pasar y fija al tocar (la ruta fijada filtra
   * también la lista). Con «Marcar para eliminar», las fichas se marcan y se
   * eliminan juntas. Se refresca cada minuto mientras se ve.
   */
  import { onDestroy, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { aQueryCalendario, ahoraEn, detalleOcupacion, diasQueCaben, enRango, filasPorHora, finDeSemana, fraccion, horaMinuto, leyenda, muescasDe, puntas, textoOcupacion, totales, type ModoOcupacion } from '#lib/dominio/salida/calendario.ts'
  import { aDia, deDia, etiquetaEstado } from '#lib/dominio/salida/filtro.ts'
  import { resumen } from '#lib/dominio/salida/resultado.ts'
  import type { Calendario, EstadoSalida, ResultadoOperacion, RutaCalendario, SalidaCalendario, SalidaFila } from '#lib/dominio/salida/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { seleccion as selectClase } from '#lib/ui/estilos.ts'
  import type { AccionSalida } from './acciones.ts'
  import { eliminarSalidas, fetchCalendario } from './api.ts'
  import { salidas } from './estado.svelte.ts'
  import MenuSalida from './MenuSalida.svelte'
  import ResultadoDialogo from './ResultadoDialogo.svelte'

  let { onelegir, porEstado = $bindable(null), rutaNombre = $bindable(null) }: {
    onelegir: (a: AccionSalida, s: SalidaFila) => void
    porEstado?: Partial<Record<EstadoSalida, number>> | null
    rutaNombre?: string | null
  } = $props()

  /** Ancho de una columna de día y de la columna de horas, en px. */
  const COLUMNA = 152
  const HORAS = 72

  let datos = $state.raw<Calendario | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let ahora = $state(new Date())
  let resaltada = $state<number | null>(null)
  let marcando = $state(false)
  let marcadas = $state<ReadonlySet<number>>(new Set())
  let confirmar = $state(false)
  let eliminando = $state(false)
  let resultado = $state.raw<ResultadoOperacion | null>(null)

  const columnas = $derived(salidas.columnas(true))
  const consulta = $derived(aQueryCalendario({ dias: columnas, estados: salidas.estados, empresas: salidas.empresas, ruta: null, bus: null }))
  const rutas = $derived(new Map((datos?.rutas ?? []).map((r) => [r.id, r])))
  const puedeEliminar = $derived(!!salidas.opciones?.puede.eliminar)

  // —— Datos ——
  let pedido = 0
  export async function cargar(silencioso = false) {
    const n = ++pedido
    if (!silencioso) cargando = true
    error = ''
    try {
      const d = await fetchCalendario(consulta, silencioso)
      if (n !== pedido) return
      datos = d
      porEstado = d.porEstado
    } catch (e) {
      if (n === pedido && !silencioso) error = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver las salidas.' : textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void consulta
    untrack(() => cargar())
  })
  const reloj = setInterval(() => (ahora = new Date()), 30_000)
  const refresco = setInterval(() => document.visibilityState === 'visible' && void cargar(true), 60_000)
  onDestroy(() => (clearInterval(reloj), clearInterval(refresco)))

  // —— Lo que se ve: hora exacta, rango y ruta fijada ——
  const delFiltro = $derived((datos?.items ?? []).filter((s) => {
    const h = horaMinuto(s.fecha)
    return (!salidas.hora || h === salidas.hora) && enRango(h, salidas.rango)
  }))
  const entradas = $derived(leyenda(delFiltro, datos?.rutas ?? []))
  const visibles = $derived(salidas.ruta === null ? delFiltro : delFiltro.filter((s) => s.rutaId === salidas.ruta))
  const filas = $derived(filasPorHora(visibles, columnas))
  const muescas = $derived(muescasDe(salidas.ruta === null ? datos?.items ?? [] : (datos?.items ?? []).filter((s) => s.rutaId === salidas.ruta), columnas))
  const porDia = $derived.by(() => {
    const m = new Map<string, SalidaCalendario[]>()
    for (const s of visibles) {
      const d = aDia(new Date(s.fecha))
      m.set(d, [...(m.get(d) ?? []), s])
    }
    return m
  })
  const enfoque = $derived(salidas.ruta ?? resaltada)

  $effect(() => {
    const r = salidas.ruta
    rutaNombre = r === null ? null : (rutas.get(r) ? puntas(rutas.get(r)!) : null)
  })
  // Una ruta fijada que se queda sin salidas a la vista se suelta: filtraría sin que se vea por qué.
  $effect(() => {
    if (datos && salidas.ruta !== null && !entradas.some((e) => e.ruta.id === salidas.ruta)) untrack(() => (salidas.ruta = null))
  })
  // Lo marcado que deja de verse ya no cuenta: no se elimina lo que no se ve.
  $effect(() => {
    const ids = new Set(filas.flatMap((f) => [...f.celdas.values()].flat()).map((s) => s.id))
    const actuales = untrack(() => marcadas)
    if ([...actuales].some((id) => !ids.has(id))) marcadas = new Set([...actuales].filter((id) => ids.has(id)))
  })

  // —— El ancho: cuántos días caben ——
  let marco = $state<HTMLElement | null>(null)
  $effect(() => {
    if (!marco) return
    const ro = new ResizeObserver(([e]) => (salidas.caben = diasQueCaben((e?.contentRect.width ?? 0) - HORAS, COLUMNA)))
    ro.observe(marco)
    return () => ro.disconnect()
  })

  // —— Ahora ——
  const hoy = $derived(ahoraEn(ahora))
  /** La primera fila después de ahora, si hoy está a la vista: ahí va la línea del ahora. */
  const filaAhora = $derived(columnas.includes(hoy.dia) ? filas.findIndex((f) => f.hora > hoy.hora) : -2)

  // —— Textos ——
  const semana = new Intl.DateTimeFormat('es-GT', { weekday: 'short' })
  const larga = new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long' })
  const mes = new Intl.DateTimeFormat('es-GT', { month: 'short' })
  function resumenDia(d: string): string {
    const t = totales(porDia.get(d) ?? [])
    if (!t.salidas) return 'Sin salidas'
    const base = `${t.salidas} ${t.salidas === 1 ? 'salida' : 'salidas'}`
    return salidas.verOcupacion && t.capacidad ? `${base}, ${Math.round((t.vendidos / t.capacidad) * 100)} %` : base
  }
  const porcientoDia = (d: string) => {
    const t = totales(porDia.get(d) ?? [])
    return t.capacidad ? Math.min(100, (t.vendidos / t.capacidad) * 100) : 0
  }
  const ruta = (s: SalidaCalendario): RutaCalendario | undefined => rutas.get(s.rutaId)
  const siglas = (s: SalidaCalendario) => (ruta(s) ? puntas(ruta(s)!) : `Ruta ${s.rutaId}`)
  function etiqueta(s: SalidaCalendario): string {
    const r = ruta(s)
    return [`${horaMinuto(s.fecha)}, ${r?.nombre ?? siglas(s)}`, etiquetaEstado(s.estado).etiqueta, s.atrasada ? 'atrasada' : '', detalleOcupacion(s)].filter(Boolean).join(', ')
  }
  const MODOS: { id: ModoOcupacion; nombre: string }[] = [
    { id: 'asientos', nombre: 'Asientos' },
    { id: 'porciento', nombre: 'Porciento' },
  ]

  // —— Marcar y eliminar ——
  function alternarMarcado(id: number) {
    const s = new Set(marcadas)
    if (!s.delete(id)) s.add(id)
    marcadas = s
  }
  function dejarDeMarcar() {
    marcando = false
    marcadas = new Set()
  }
  async function eliminar() {
    eliminando = true
    try {
      const r = await eliminarSalidas([...marcadas])
      const { texto, severidad } = resumen(r, 'eliminar')
      if (severidad === 'success') avisos.exito(texto)
      else if (severidad === 'warning') avisos.aviso(texto)
      else avisos.error(texto)
      if (r.omitidas.length) resultado = r
      dejarDeMarcar()
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudieron eliminar las salidas.')
    } finally {
      eliminando = false
      confirmar = false
      void cargar(true)
    }
  }

  const ficha = (s: SalidaCalendario) => {
    const tenue = enfoque !== null && s.rutaId !== enfoque
    const estado = s.estado === 'cancelada' ? 'text-rojo line-through decoration-1' : s.estado === 'finalizada' ? 'text-tinta-3' : 'text-tinta'
    const marcada = marcadas.has(s.id)
    return `relative flex h-8 w-full items-center justify-between gap-1 overflow-hidden rounded-md border px-2 text-left text-sm transition-opacity ${marcada ? 'border-jade bg-jade-suave ring-2 ring-jade' : 'border-linea bg-papel hover:border-linea-2'} ${tenue ? 'opacity-30' : ''} ${estado}`
  }
</script>

{#snippet contenidoFicha(s: SalidaCalendario)}
  {#if salidas.verOcupacion && fraccion(s) !== null}
    <span class="absolute inset-y-0 left-0 bg-jade-suave" style:width="{fraccion(s)! * 100}%" aria-hidden="true"></span>
  {/if}
  <span class="relative flex min-w-0 items-center gap-1.5">
    {#if s.estado === 'iniciada'}<span class="size-1.5 shrink-0 rounded-full bg-jade" aria-hidden="true"></span>{:else if s.atrasada}<span class="size-1.5 shrink-0 rounded-full bg-ambar" aria-hidden="true"></span>{/if}
    <span class="truncate font-medium">{siglas(s)}</span>
  </span>
  {#if salidas.verOcupacion}<span class="relative shrink-0 text-xs text-tinta-2 tabular-nums">{textoOcupacion(s, salidas.modo)}</span>{/if}
{/snippet}

{#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

<div class="flex flex-wrap items-center justify-between gap-3">
  <div class="flex flex-wrap items-center gap-3">
    <label class="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" role="switch" class="peer sr-only" checked={salidas.verOcupacion} onchange={(e) => (salidas.verOcupacion = e.currentTarget.checked)} />
      <span class="relative h-5 w-9 rounded-full bg-linea-2 transition-colors peer-checked:bg-jade peer-focus-visible:ring-3 peer-focus-visible:ring-jade/30 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-papel after:shadow after:transition-transform peer-checked:after:translate-x-4" aria-hidden="true"></span>
      Ocupación
    </label>
    {#if salidas.verOcupacion}<Segmentado etiqueta="Cómo se ve lo ocupado" opciones={MODOS} valor={salidas.modo} onelegir={(m) => (salidas.modo = m)} />{/if}
    {#if muescas.length > 1}
      <div class="flex items-center gap-2 text-sm text-tinta-2" role="group" aria-label="Rango de horas">
        Entre las
        <select class="{selectClase} h-9 w-24" aria-label="Desde las" value={salidas.rango?.desde ?? muescas[0]} onchange={(e) => {
          const desde = e.currentTarget.value
          const hasta = salidas.rango?.hasta ?? muescas[muescas.length - 1]!
          salidas.rango = desde === muescas[0] && hasta === muescas[muescas.length - 1] ? null : { desde, hasta: hasta < desde ? desde : hasta }
        }}>
          {#each muescas as h (h)}<option value={h}>{h}</option>{/each}
        </select>
        y las
        <select class="{selectClase} h-9 w-24" aria-label="Hasta las" value={salidas.rango?.hasta ?? muescas[muescas.length - 1]} onchange={(e) => {
          const hasta = e.currentTarget.value
          const desde = salidas.rango?.desde ?? muescas[0]!
          salidas.rango = desde === muescas[0] && hasta === muescas[muescas.length - 1] ? null : { desde: desde > hasta ? hasta : desde, hasta }
        }}>
          {#each muescas as h (h)}<option value={h}>{h}</option>{/each}
        </select>
        {#if salidas.rango}<button type="button" class="grid size-8 place-items-center rounded-md hover:bg-realce" aria-label="Todo el día" title="Todo el día" onclick={() => (salidas.rango = null)}><Icono nombre="close" tam={18} /></button>{/if}
      </div>
    {/if}
  </div>
  {#if puedeEliminar}
    <button type="button" class="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium {marcando ? 'border-jade bg-jade-suave text-jade' : 'border-linea-2 text-tinta-2 hover:bg-realce'}" aria-pressed={marcando} onclick={() => (marcando ? dejarDeMarcar() : (marcando = true))}>
      <Icono nombre={marcando ? 'check-box' : 'library-add-check-outline'} tam={18} />{marcando ? 'Marcando para eliminar' : 'Marcar para eliminar'}
    </button>
  {/if}
</div>

{#if datos?.truncado}
  <p class="flex items-center gap-2 rounded-md bg-ambar-suave p-3 text-sm text-ambar"><Icono nombre="warning-outline" tam={18} />Hay más salidas de las que se muestran. Mira menos días o filtra por empresa.</p>
{/if}

<div class="grid items-start gap-4 @5xl:grid-cols-[minmax(0,1fr)_15rem]">
  <!-- La grilla -->
  <div bind:this={marco} class="relative min-w-0" aria-busy={cargando}>
    {#if cargando}<div class="absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse bg-jade"></div>{/if}
    {#if !datos && cargando}
      <div class="h-96 animate-pulse rounded-lg bg-realce"></div>
    {:else}
      <div class="max-h-[calc(100dvh-14rem)] overflow-auto rounded-lg border border-linea bg-papel">
        <div role="grid" aria-label="Calendario de salidas: días en columnas, horas en filas" aria-multiselectable={marcando || undefined} class="grid min-w-max" style:grid-template-columns="{HORAS}px repeat({columnas.length}, minmax({COLUMNA}px, 1fr))">
          <div role="row" class="contents">
            <div role="columnheader" class="sticky top-0 left-0 z-20 grid place-items-center border-r border-b border-linea bg-papel text-tinta-3"><Icono nombre="schedule-outline" tam={18} /><span class="sr-only">Hora</span></div>
            {#each columnas as d (d)}
              {@const fecha = deDia(d)}
              {@const esHoy = d === hoy.dia}
              <div role="columnheader" aria-current={esHoy ? 'date' : undefined} aria-label="{larga.format(fecha)}: {resumenDia(d)}" class="sticky top-0 z-10 flex flex-col gap-0.5 border-b border-l border-linea px-2.5 pt-2 pb-2 first-of-type:border-l-0 {esHoy ? 'bg-jade-suave' : finDeSemana(d) ? 'bg-anden' : 'bg-papel'}">
                <span class="flex items-baseline gap-1.5">
                  <span class="text-sm text-tinta-2 capitalize">{semana.format(fecha).replace('.', '')}</span>
                  <span class="letrero text-2xl leading-none font-bold {esHoy ? 'text-jade' : ''}">{fecha.getDate()}</span>
                  {#if fecha.getDate() === 1 || d === columnas[0]}<span class="text-sm text-tinta-3">{mes.format(fecha).replace('.', '')}</span>{/if}
                </span>
                <span class="text-xs text-tinta-3 tabular-nums">{resumenDia(d)}</span>
                {#if salidas.verOcupacion}<span class="mt-1 h-1 overflow-hidden rounded-full bg-linea" aria-hidden="true"><span class="block h-full rounded-full bg-jade" style:width="{porcientoDia(d)}%"></span></span>{/if}
              </div>
            {/each}
          </div>

          {#each filas as f, i (f.hora)}
            {@const lineaAhora = i === filaAhora}
            <div role="row" class="contents">
              <div role="rowheader" class="sticky left-0 z-10 border-r border-b border-linea bg-papel px-2 py-1.5 text-right text-sm tabular-nums {f.hora === salidas.hora ? 'font-semibold text-jade' : 'text-tinta-2'} {lineaAhora ? 'border-t-2 border-t-jade' : ''}">{f.hora}</div>
              {#each columnas as d (d)}
                <div role="gridcell" class="flex flex-col gap-1 border-b border-l border-linea p-1 {finDeSemana(d) && d !== hoy.dia ? 'bg-anden/60' : ''} {lineaAhora && d === hoy.dia ? 'border-t-2 border-t-jade' : ''}">
                  {#each f.celdas.get(d) ?? [] as s (s.id)}
                    {#if marcando}
                      <button type="button" class={ficha(s)} aria-label={etiqueta(s)} aria-pressed={marcadas.has(s.id)} title={etiqueta(s)} onclick={() => alternarMarcado(s.id)}>{@render contenidoFicha(s)}</button>
                    {:else}
                      <MenuSalida salida={s.id} opciones={salidas.opciones} {onelegir} etiqueta={etiqueta(s)}>
                        {#snippet disparador(props)}
                          <button {...props} type="button" class={ficha(s)} title={etiqueta(s)} onpointerenter={() => (resaltada = s.rutaId)} onpointerleave={() => (resaltada = null)}>{@render contenidoFicha(s)}</button>
                        {/snippet}
                      </MenuSalida>
                    {/if}
                  {/each}
                </div>
              {/each}
            </div>
          {/each}
          {#if filaAhora === filas.length && filas.length}
            <div class="col-span-full h-0.5 bg-jade" aria-hidden="true"></div>
          {/if}
        </div>
        {#if datos && !filas.length}
          <p class="px-4 py-12 text-center text-sm text-tinta-2">No hay salidas en estos días con estos filtros.</p>
        {/if}
      </div>
    {/if}
  </div>

  <!-- La leyenda -->
  {#if entradas.length}
    <aside class="flex flex-col gap-2 rounded-lg border border-linea bg-papel p-3" aria-label="Rutas">
      <h3 class="text-sm font-semibold">Rutas</h3>
      <p class="text-xs text-tinta-3">Toca una para ver solo sus salidas.</p>
      <ul class="flex max-h-72 flex-col gap-0.5 overflow-y-auto @5xl:max-h-[calc(100dvh-20rem)]">
        {#each entradas as e (e.ruta.id)}
          {@const fijada = salidas.ruta === e.ruta.id}
          <li>
            <button type="button" aria-pressed={fijada} title={e.ruta.nombre} class="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm {fijada ? 'bg-jade-suave font-semibold text-jade' : 'hover:bg-realce'}" onpointerenter={() => (resaltada = e.ruta.id)} onpointerleave={() => (resaltada = null)} onfocus={() => (resaltada = e.ruta.id)} onblur={() => (resaltada = null)} onclick={() => (salidas.ruta = fijada ? null : e.ruta.id)}>
              {#if fijada}<Icono nombre="push-pin" tam={15} />{/if}
              <span class="min-w-0 flex-1 truncate">{puntas(e.ruta)}</span>
              <span class="text-xs text-tinta-3 tabular-nums">{e.salidas}</span>
            </button>
          </li>
        {/each}
      </ul>
    </aside>
  {/if}
</div>

{#if marcando && marcadas.size}
  <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t border-linea bg-papel/95 px-4 py-2 backdrop-blur lg:bottom-0 lg:-mx-8 lg:px-8" role="toolbar" aria-label="Salidas marcadas">
    <div class="flex items-center gap-3">
      <span class="font-medium">{marcadas.size === 1 ? '1 salida marcada' : `${marcadas.size} salidas marcadas`}</span>
      <button type="button" class="text-sm text-tinta-2 hover:text-tinta" onclick={() => (marcadas = new Set())}>Desmarcar</button>
      <Boton class="ml-auto" variante="peligro" tam="sm" icono="delete-outline" onclick={() => (confirmar = true)}>Eliminar</Boton>
    </div>
  </div>
{/if}

{#if confirmar}
  <Dialogo titulo={marcadas.size === 1 ? '¿Eliminar 1 salida?' : `¿Eliminar ${marcadas.size} salidas?`} descripcion="Las que tengan boletos o asientos apartados se quedan como están. No se puede deshacer." ancho="sm" bind:abierto={() => true, (x) => !x && !eliminando && (confirmar = false)}>
    <p class="text-sm text-tinta-2">Si alguna no se puede eliminar, verás por qué.</p>
    {#snippet pie()}
      <Boton variante="quieto" disabled={eliminando} onclick={() => (confirmar = false)}>Volver</Boton>
      <Boton variante="peligro" ocupado={eliminando} onclick={eliminar}>Eliminar</Boton>
    {/snippet}
  </Dialogo>
{/if}
{#if resultado}<ResultadoDialogo {resultado} operacion="eliminar" oncerrar={() => (resultado = null)} />{/if}
