<script lang="ts">
  /**
   * La lista de salidas del filtro compartido, paginada en el servidor: una
   * tabla en pantallas anchas y tarjetas en las angostas. Un clic abre la
   * salida; cada fila tiene su menú de acciones. Se refresca cada minuto
   * mientras se ve.
   */
  import { onDestroy, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { aQuery } from '#lib/dominio/salida/filtro.ts'
  import type { EstadoSalida, PaginaSalidas, SalidaFila } from '#lib/dominio/salida/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'
  import type { AccionSalida } from './acciones.ts'
  import { fetchSalidas } from './api.ts'
  import EstadoSalidaPastilla from './EstadoSalida.svelte'
  import { salidas } from './estado.svelte.ts'
  import { diaCorto, horaCorta } from './formato.ts'
  import MenuSalida from './MenuSalida.svelte'
  import Ocupacion from './Ocupacion.svelte'

  let { onelegir, porEstado = $bindable(null), total = $bindable(null) }: {
    onelegir: (a: AccionSalida, s: SalidaFila) => void
    porEstado?: Partial<Record<EstadoSalida, number>> | null
    total?: number | null
  } = $props()

  const POR_PAGINA = [10, 25, 50, 100]
  let pagina = $state(1)
  let porPagina = $state(25)
  let datos = $state.raw<PaginaSalidas | null>(null)
  let cargando = $state(false)
  let error = $state('')

  // Cualquier cambio del filtro (salvo la página) vuelve a la primera.
  const sinPagina = $derived(aQuery(salidas.filtroLista(1, porPagina)))
  $effect(() => {
    void sinPagina
    untrack(() => (pagina = 1))
  })
  const consulta = $derived(aQuery(salidas.filtroLista(pagina, porPagina)))

  let pedido = 0
  export async function cargar(silencioso = false) {
    const n = ++pedido
    if (!silencioso) cargando = true
    error = ''
    try {
      const r = await fetchSalidas(consulta, silencioso)
      if (n !== pedido) return
      datos = r
      porEstado = r.porEstado
      total = r.total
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
  const refresco = setInterval(() => document.visibilityState === 'visible' && void cargar(true), 60_000)
  onDestroy(() => clearInterval(refresco))

  const totalPaginas = $derived(datos ? Math.max(1, Math.ceil(datos.total / porPagina)) : 1)
  const conDia = $derived(salidas.sinFecha || salidas.dias !== 1)
  const bus = (s: SalidaFila) => (s.bus ? `Bus ${s.bus.codigo}` : 'Sin bus')
  const apagada = (s: SalidaFila) => s.estado === 'cancelada' || s.estado === 'finalizada'
  function tecla(e: KeyboardEvent, s: SalidaFila) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onelegir('ver', s)
    }
  }
</script>

{#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

<div class="relative" aria-busy={cargando}>
  {#if cargando && datos}<div class="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-jade"></div>{/if}

  {#if datos && !datos.items.length}
    <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-center">
      <Icono nombre="departure-board-outline" tam={32} class="text-tinta-3" />
      <p class="font-medium">No hay salidas {salidas.sinFecha ? 'con estos filtros' : 'en estos días con estos filtros'}.</p>
      <p class="text-sm text-tinta-2">Prueba con otro día o con más estados.</p>
    </div>
  {:else if !datos && cargando}
    <div class="flex flex-col gap-2">{#each { length: 6 } as _, i (i)}<div class="h-16 animate-pulse rounded-md bg-realce"></div>{/each}</div>
  {:else if datos}
    <!-- Pantalla ancha: tabla -->
    <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @4xl:block">
      <table class="w-full border-collapse text-sm">
        <thead class="border-b border-linea text-left text-tinta-2">
          <tr>
            <th scope="col" class="px-3 py-2.5 font-medium">Sale</th>
            <th scope="col" class="px-3 py-2.5 font-medium">Ruta</th>
            <th scope="col" class="px-3 py-2.5 font-medium">Bus</th>
            <th scope="col" class="px-3 py-2.5 font-medium">Ocupación</th>
            <th scope="col" class="px-3 py-2.5 font-medium">Estado</th>
            <th scope="col" class="w-12 px-3"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          {#each datos.items as s (s.id)}
            <tr tabindex="0" class="cursor-pointer border-b border-linea last:border-b-0 hover:bg-realce/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jade {apagada(s) ? 'text-tinta-3' : ''}" onclick={() => onelegir('ver', s)} onkeydown={(e) => tecla(e, s)}>
              <td class="px-3 py-2 whitespace-nowrap">
                <span class="letrero text-xl leading-none font-bold tabular-nums">{horaCorta(s.fecha)}</span>
                {#if conDia}<span class="ml-2 text-tinta-2">{diaCorto(s.fecha)}</span>{/if}
              </td>
              <td class="max-w-80 px-3 py-2">
                <div class="truncate font-medium" title={s.ruta.nombre}>{s.ruta.nombre}</div>
                <div class="truncate text-xs text-tinta-3">Salida {s.id}{s.empresa ? `, ${s.empresa.nombre}` : ''}</div>
              </td>
              <td class="px-3 py-2 whitespace-nowrap">{#if s.bus}{s.bus.codigo}{#if s.bus.matricula}<span class="ml-1 text-tinta-3">{s.bus.matricula}</span>{/if}{:else}<span class="text-ambar">Sin bus</span>{/if}</td>
              <td class="px-3 py-2"><Ocupacion vendidos={s.vendidos} capacidad={s.capacidad} anulada={s.estado === 'cancelada'} /></td>
              <td class="px-3 py-2"><EstadoSalidaPastilla estado={s.estado} atrasada={s.atrasada} pausada={s.ventaPausada} /></td>
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
              <td class="px-1 py-1 text-right" onclick={(e) => e.stopPropagation()}><MenuSalida salida={s} opciones={salidas.opciones} conVer={false} {onelegir} etiqueta="Acciones de la salida {s.id}" /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <!-- Pantalla angosta: tarjetas -->
    <ul class="flex flex-col gap-2 @4xl:hidden">
      {#each datos.items as s (s.id)}
        <li class="flex items-stretch rounded-md border border-linea bg-papel {apagada(s) ? 'text-tinta-3' : ''}">
          <button type="button" class="flex min-w-0 flex-1 items-stretch gap-3 p-3 text-left" onclick={() => onelegir('ver', s)}>
            <span class="flex w-16 shrink-0 flex-col justify-center border-r border-dashed border-linea-2 pr-3">
              <span class="letrero text-xl leading-none font-bold tabular-nums">{horaCorta(s.fecha)}</span>
              {#if conDia}<span class="mt-1 text-xs text-tinta-2">{diaCorto(s.fecha)}</span>{/if}
            </span>
            <span class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="truncate font-medium">{s.ruta.nombre}</span>
              <span class="truncate text-sm text-tinta-2">{bus(s)}{s.empresa ? `, ${s.empresa.nombre}` : ''}</span>
              <span class="flex flex-wrap items-center gap-3"><EstadoSalidaPastilla estado={s.estado} atrasada={s.atrasada} pausada={s.ventaPausada} /><Ocupacion vendidos={s.vendidos} capacidad={s.capacidad} anulada={s.estado === 'cancelada'} /></span>
            </span>
          </button>
          <span class="flex items-start p-1.5"><MenuSalida salida={s} opciones={salidas.opciones} conVer={false} {onelegir} etiqueta="Acciones de la salida {s.id}" /></span>
        </li>
      {/each}
    </ul>

    <nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Páginas">
      <label class="flex items-center gap-2 text-sm text-tinta-2">
        Por página
        <select class="{seleccion} h-9 w-20" value={porPagina} onchange={(e) => ((porPagina = Number(e.currentTarget.value)), (pagina = 1))}>
          {#each POR_PAGINA as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </label>
      <div class="flex items-center gap-1">
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina <= 1} aria-label="Página anterior" onclick={() => (pagina = Math.max(1, pagina - 1))}><Icono nombre="chevron-left" /></button>
        <span class="min-w-28 text-center text-sm tabular-nums">Página {pagina} de {totalPaginas}</span>
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina >= totalPaginas} aria-label="Página siguiente" onclick={() => (pagina = Math.min(totalPaginas, pagina + 1))}><Icono nombre="chevron-right" /></button>
      </div>
    </nav>
  {/if}
</div>
