<script lang="ts">
  /**
   * Pendientes de envío: lo que espera en la bodega de la estación para
   * salir (recibidas y transbordos), agrupado por destino con los días que
   * lleva esperando. Desde aquí se cambia la ruta por la que viajará y se va
   * a «Encomiendas por salida» a embarcarlas.
   */
  import { antiguedad, etiquetaModalidad, porDestino } from '#lib/dominio/encomienda/reglas.ts'
  import type { ContextoEncomienda, FilaEncomienda } from '#lib/dominio/encomienda/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import CambiarRutaDialogo from '#lib/encomienda/CambiarRutaDialogo.svelte'
  import { fetchContextoEncomienda, fetchPendientesEnvio } from '#lib/encomienda/api.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import { errorVenta } from '#lib/venta/api.ts'

  /** Desde cuántos días esperando se resalta. */
  const DIAS_ALERTA = 2

  let contexto = $state.raw<ContextoEncomienda | null>(null)
  let estacion = $state<number | null>(null)
  let filas = $state.raw<FilaEncomienda[]>([])
  let busqueda = $state('')
  let cargando = $state(false)
  let error = $state('')
  let cambio = $state.raw<{ fila: FilaEncomienda; desde: number } | null>(null)

  const estacionId = $derived(contexto?.estacion?.id ?? estacion)
  const estacionConsulta = $derived(contexto?.estacion ? null : estacion)
  const nombreEstacion = $derived(contexto?.estacion?.nombre ?? contexto?.estaciones.find((e) => e.id === estacion)?.nombre ?? null)
  const propio = $derived(acceso.estacionTrabajo?.departamento ?? null)
  const visibles = $derived.by(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return filas
    return filas.filter((f) => [f.codigo, f.remitente.nombre, f.destinatario.nombre, f.destino.nombre, f.contenido].some((t) => t.toLowerCase().includes(q)))
  })
  const grupos = $derived(porDestino(visibles))
  const bultos = $derived(filas.reduce((n, f) => n + f.bultos, 0))
  const destinos = $derived(new Set(filas.map((f) => f.destino.id)).size)
  const atrasadas = $derived(filas.filter((f) => antiguedad(f.creada) > DIAS_ALERTA).length)

  const espera = (f: FilaEncomienda) => {
    const n = antiguedad(f.creada)
    return n === 0 ? 'Hoy' : n === 1 ? 'Ayer' : `${n} días`
  }
  const tonoEspera = (f: FilaEncomienda) => {
    const n = antiguedad(f.creada)
    return n > DIAS_ALERTA ? 'bg-rojo-suave text-rojo' : n > 0 ? 'bg-ambar-suave text-ambar' : 'bg-realce text-tinta-2'
  }

  $effect(() => {
    fetchContextoEncomienda().then(
      (c) => (contexto = c),
      (x) => (error = errorVenta(x)?.error ?? 'No se pudo cargar la estación.'),
    )
  })

  let pedido = 0
  $effect(() => {
    const est = estacionId
    const consulta = estacionConsulta
    if (!contexto) return
    if (!est) {
      filas = []
      return
    }
    cargar(consulta)
  })

  function cargar(consulta = estacionConsulta, silencioso = false) {
    const n = ++pedido
    cargando = true
    error = ''
    fetchPendientesEnvio(consulta, silencioso).then(
      (r) => n === pedido && ((filas = r), (cargando = false)),
      (x) => n === pedido && ((error = errorVenta(x)?.error ?? 'No se pudo cargar lo pendiente de envío.'), (cargando = false)),
    )
  }

  function abrirRuta(f: FilaEncomienda) {
    const desde = f.ubicacion?.id ?? estacionId
    if (desde) cambio = { fila: f, desde }
  }
</script>

<svelte:head><title>Pendientes de envío · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="letrero text-3xl font-bold">Pendientes de envío</h1>
      <p class="text-sm text-tinta-2">{nombreEstacion ? `Lo que espera en la bodega de ${nombreEstacion} para salir.` : 'Lo que espera en bodega para salir.'}</p>
    </div>
    <div class="flex flex-wrap items-end gap-2">
      {#if contexto && !contexto.estacion}
        <label class="flex min-w-56 flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Estación</span>
          <EstacionSelect valor={estacion} estaciones={contexto.estaciones} {propio} vacio="Elige la estación" oncambio={(id) => (estacion = id)} />
        </label>
      {/if}
      <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" disabled={!estacionId} onclick={() => cargar()}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
      <Boton variante="principal" icono="local-shipping-outline" href={enlace('encomienda-salida') ?? undefined}>Embarcar por salida</Boton>
    </div>
  </header>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if filas.length}
    <section class="flex flex-wrap items-end gap-x-10 gap-y-3 rounded-lg bg-asfalto px-5 py-4 text-sobre-asfalto" aria-label="Totales">
      <p><span class="letrero block text-4xl font-bold tabular-nums">{filas.length}</span><span class="text-sm text-sobre-asfalto/70">{filas.length === 1 ? 'encomienda' : 'encomiendas'}</span></p>
      <p><span class="letrero block text-4xl font-bold tabular-nums">{bultos}</span><span class="text-sm text-sobre-asfalto/70">{bultos === 1 ? 'bulto' : 'bultos'}</span></p>
      <p><span class="letrero block text-4xl font-bold tabular-nums">{destinos}</span><span class="text-sm text-sobre-asfalto/70">{destinos === 1 ? 'destino' : 'destinos'}</span></p>
      <p><span class="letrero block text-4xl font-bold tabular-nums {atrasadas ? 'text-rojo-asfalto' : ''}">{atrasadas}</span><span class="text-sm text-sobre-asfalto/70">con más de {DIAS_ALERTA} días</span></p>
      {#if filas.length > 5}
        <label class="relative ml-auto w-full max-w-sm min-w-56 text-tinta">
          <span class="sr-only">Filtrar</span>
          <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
          <input class="{control} pl-9" placeholder="Código, cliente o destino" bind:value={busqueda} />
        </label>
      {/if}
    </section>
  {/if}

  {#if cargando && !filas.length}
    <div class="flex flex-col gap-3">{#each { length: 3 } as _, i (i)}<div class="h-28 animate-pulse rounded-lg bg-realce"></div>{/each}</div>
  {:else if !error && !visibles.length}
    <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-tinta-2">
      <Icono nombre="inventory-2-outline" tam={32} class="text-tinta-3" />
      <p class="text-sm">{!estacionId ? 'Elige la estación para ver su bodega.' : filas.length ? 'Nada coincide con el filtro.' : 'No hay encomiendas esperando salir.'}</p>
    </div>
  {:else}
    <div class="grid grid-cols-1 items-start gap-4 @6xl:grid-cols-2">
      {#each grupos as g (g.destino.id)}
        <section class="overflow-hidden rounded-lg border border-linea bg-papel" aria-labelledby="pe-{g.destino.id}">
          <h2 id="pe-{g.destino.id}" class="flex items-baseline justify-between gap-3 border-b border-linea px-4 py-3">
            <span class="letrero text-xl font-bold">{g.destino.nombre}</span>
            <span class="text-sm text-tinta-2 tabular-nums">{g.filas.length} {g.filas.length === 1 ? 'encomienda' : 'encomiendas'}</span>
          </h2>
          <ul>
            {#each g.filas as f (f.id)}
              <li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-linea px-4 py-2.5 last:border-b-0">
                <span class="min-w-0">
                  <span class="flex flex-wrap items-baseline gap-x-2">
                    <b class="font-semibold tabular-nums">{f.codigo}</b>
                    <span class="truncate">{f.remitente.nombre} a {f.destinatario.nombre}</span>
                  </span>
                  <span class="block truncate text-xs text-tinta-3">{f.bultos} {f.bultos === 1 ? 'bulto' : 'bultos'}, {f.contenido}, {etiquetaModalidad(f.modalidad).toLowerCase()}{f.estado === 'desembarcada' ? ', transbordo' : ''}</span>
                  <span class="block truncate text-xs text-tinta-2">{f.empresa.alias ?? f.empresa.nombre} por {f.ruta?.nombre ?? 'ninguna ruta todavía'}</span>
                </span>
                <span class="flex items-center gap-1.5">
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums {tonoEspera(f)}">{espera(f)}</span>
                  {#if contexto?.permisos.registrar}
                    <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cambiar la ruta de {f.codigo}" title="Cambiar la ruta" onclick={() => abrirRuta(f)}><Icono nombre="alt-route" tam={20} /></button>
                  {/if}
                </span>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {/if}
</div>

{#if cambio}
  <CambiarRutaDialogo encomienda={cambio.fila} desde={cambio.desde} onlisto={() => cargar(estacionConsulta, true)} oncerrar={() => (cambio = null)} />
{/if}
