<script lang="ts">
  /**
   * Salidas: la lista (`/salidas`) y el calendario (`/salidas/calendario`),
   * con los mismos controles arriba y las mismas acciones en el menú de cada
   * salida. Cambiar de vista conserva el filtro. `?ver=id` abre esa salida.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { untrack } from 'svelte'
  import type { EstadoSalida, SalidaFila } from '#lib/dominio/salida/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { destino, enlace, resolver } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import type { AccionSalida } from './acciones.ts'
  import AccionesSalida from './AccionesSalida.svelte'
  import CalendarioSalidas from './CalendarioSalidas.svelte'
  import ControlesSalidas from './ControlesSalidas.svelte'
  import { salidas } from './estado.svelte.ts'
  import ListaSalidas from './ListaSalidas.svelte'

  let { vista }: { vista: 'lista' | 'calendario' } = $props()

  let porEstado = $state<Partial<Record<EstadoSalida, number>> | null>(null)
  let total = $state<number | null>(null)
  let rutaNombre = $state<string | null>(null)
  let acciones = $state<ReturnType<typeof AccionesSalida> | null>(null)
  let lista = $state<ReturnType<typeof ListaSalidas> | null>(null)
  let calendario = $state<ReturnType<typeof CalendarioSalidas> | null>(null)

  // Cada vista empieza con sus días: la lista, uno; el calendario, los que quepan.
  // (Cada ruta monta su propia pantalla, así que basta con hacerlo al empezar.)
  untrack(() => {
    salidas.dias = vista === 'calendario' ? 'ajustar' : 1
    if (vista === 'calendario') salidas.sinFecha = false
  })
  void salidas.cargarOpciones()

  // `?ver=id` (enlaces de otras pantallas) abre esa salida.
  $effect(() => {
    const id = Number(urlActual().searchParams.get('ver'))
    const a = acciones
    if (a && Number.isInteger(id) && id > 0) untrack(() => a.ver(id))
  })
  function alVer(id: number | null) {
    const url = new URL(urlActual().href)
    if (id === null) url.searchParams.delete('ver')
    else url.searchParams.set('ver', String(id))
    if (url.search !== urlActual().search) void goto(`${url.pathname}${url.search}`, { replace: true, shallow: true })
  }

  const elegir = (a: AccionSalida, s: SalidaFila) => acciones?.ejecutar(a, s)
  const recargar = () => (vista === 'lista' ? lista?.cargar(true) : calendario?.cargar(true))

  const VISTAS = [
    { id: 'lista' as const, nombre: 'Lista' },
    { id: 'calendario' as const, nombre: 'Calendario' },
  ]
  const programar = $derived.by(() => {
    const href = enlace('salidas-programar')
    const c = href ? resolver(href) : null
    return salidas.opciones?.puede.crear && c && acceso.puedeEntrar(destino(c)) ? href : null
  })
  const subtitulo = $derived(vista === 'lista' && total !== null ? `${total.toLocaleString('es-GT')} ${total === 1 ? 'salida' : 'salidas'}` : '')
</script>

<svelte:head><title>{vista === 'lista' ? 'Salidas' : 'Calendario de salidas'} · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[110rem] flex-col gap-4 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Salidas</h1>
      <p class="min-h-5 text-sm text-tinta-2" aria-live="polite">{subtitulo}</p>
    </div>
    <div class="flex items-center gap-2">
      <Segmentado etiqueta="Vista" opciones={VISTAS} valor={vista} onelegir={(v) => v !== vista && goto(v === 'lista' ? '/salidas' : '/salidas/calendario')} />
      {#if programar}<Boton href={programar} icono="event-repeat-outline">Programar</Boton>{/if}
    </div>
  </header>

  <ControlesSalidas calendario={vista === 'calendario'} {porEstado} {rutaNombre} />

  {#if vista === 'lista'}
    <ListaSalidas bind:this={lista} onelegir={elegir} bind:porEstado bind:total />
  {:else}
    <CalendarioSalidas bind:this={calendario} onelegir={elegir} bind:porEstado bind:rutaNombre />
  {/if}
</div>

<AccionesSalida bind:this={acciones} opciones={salidas.opciones} oncambio={recargar} onver={alVer} />
