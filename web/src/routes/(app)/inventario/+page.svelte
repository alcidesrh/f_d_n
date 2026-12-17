<script lang="ts">
  /**
   * Inventario de la logística: qué hay en cada almacén (estación, taller,
   * oficina o bus), a qué costo y por qué cambió.
   *
   * - Existencias del almacén elegido, con su estado y cuánto reponer
   *   descontando lo que viene en camino.
   * - «Registrar»: entrada, salida, envío o conteo, según lo que puede ahí.
   * - Niveles de cada artículo, con el permiso de los artículos.
   * - En camino: los envíos que aún no se reciben, con «Recibir» en el destino.
   * - Por reponer: lo que toca en todos los almacenes que ve, lo más grave primero.
   * - Libro: los movimientos del almacén elegido.
   *
   * `?almacen=` y `?pestana=` quedan en la URL.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cantidad, ESTADOS, fecha, nombreAlmacen, quetzales, tiposPermitidos } from '#lib/dominio/inventario/reglas.ts'
  import type { AlmacenVisible, ArticuloBreve, EnCamino, EstadoExistencia, Existencia, ExistenciasAlmacen, PorReponer, TipoRegistrable } from '#lib/dominio/inventario/tipos.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fetchAlmacenes, fetchArticulos, fetchEnCamino, fetchExistencias, fetchPorReponer, recibir } from '#lib/inventario/api.ts'
  import Libro from '#lib/inventario/Libro.svelte'
  import Niveles from '#lib/inventario/Niveles.svelte'
  import Registrar from '#lib/inventario/Registrar.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  type Pestana = 'existencias' | 'en-camino' | 'por-reponer' | 'libro'
  const PESTANAS: Pestana[] = ['existencias', 'en-camino', 'por-reponer', 'libro']
  const PESO: Record<EstadoExistencia, number> = { agotado: 0, bajo_minimo: 1, por_reponer: 2, bien: 3 }
  const TONO: Record<EstadoExistencia, string> = {
    agotado: 'bg-rojo-suave text-rojo',
    bajo_minimo: 'bg-ambar-suave text-ambar',
    por_reponer: 'bg-realce text-tinta',
    bien: 'bg-jade-suave text-jade',
  }

  const pedidaPestana = untrack(() => urlActual().searchParams.get('pestana') as Pestana | null)
  let pestana = $state<Pestana>(pedidaPestana && PESTANAS.includes(pedidaPestana) ? pedidaPestana : 'existencias')
  let almacenId = $state<number | null>(untrack(() => Number(urlActual().searchParams.get('almacen')) || null))

  let almacenes = $state.raw<AlmacenVisible[] | null>(null)
  let datos = $state.raw<ExistenciasAlmacen | null>(null)
  let enCamino = $state.raw<EnCamino[]>([])
  let porReponer = $state.raw<PorReponer[]>([])
  let articulos = $state.raw<ArticuloBreve[]>([])
  let error = $state('')
  let cargando = $state(false)
  let version = $state(0)

  let registrando = $state<{ tipo?: TipoRegistrable; articulo?: number } | null>(null)
  let nivelando = $state.raw<Existencia | null>(null)
  let recibiendo = $state.raw<EnCamino | null>(null)
  let documentoRecibo = $state('')
  let recibiendoEnvio = $state(false)

  const variasEmpresas = $derived(new Set((almacenes ?? []).map((a) => a.empresa?.id)).size > 1)
  const opcionesAlmacen = $derived(
    (almacenes ?? []).map((a) => ({
      valor: String(a.id),
      etiqueta: `${nombreAlmacen(a, variasEmpresas)} (${[a.tipoEtiqueta, a.bus ? `bus ${a.bus.codigo}` : null, !a.activo ? 'inactivo' : null, a.faltantes ? `${a.faltantes} bajo el mínimo` : null].filter(Boolean).join(', ')})`,
    })),
  )
  const permitidos = $derived(datos ? tiposPermitidos(datos.almacen.puede, datos.almacen.activo) : [])
  const filas = $derived([...(datos?.filas ?? [])].sort((a, b) => PESO[a.estado] - PESO[b.estado] || a.articulo.nombre.localeCompare(b.articulo.nombre, 'es')))
  const articulosDelLibro = $derived.by(() => {
    const vistos = new Map(articulos.map((a) => [a.id, a]))
    for (const e of datos?.filas ?? []) if (!vistos.has(e.articulo.id)) vistos.set(e.articulo.id, e.articulo)
    return [...vistos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  })
  const opcionesPestana = $derived([
    { id: 'existencias' as const, nombre: 'Existencias' },
    { id: 'en-camino' as const, nombre: enCamino.length ? `En camino (${enCamino.length})` : 'En camino' },
    { id: 'por-reponer' as const, nombre: porReponer.length ? `Por reponer (${porReponer.length})` : 'Por reponer' },
    { id: 'libro' as const, nombre: 'Libro' },
  ])

  function conQuery(cambios: Record<string, string | null>) {
    const q = new URLSearchParams(urlActual().search)
    for (const [k, v] of Object.entries(cambios)) v === null ? q.delete(k) : q.set(k, v)
    void goto(`?${q}`, { replace: true, shallow: true })
  }

  function elegirPestana(p: Pestana) {
    pestana = p
    conQuery({ pestana: p })
  }
  function elegirAlmacen(id: number | null) {
    if (id === almacenId) return
    almacenId = id
    datos = null
    conQuery({ almacen: id ? String(id) : null })
    void cargarExistencias()
  }

  async function cargarAlmacenes(silencioso = false) {
    try {
      const lista = await fetchAlmacenes(silencioso)
      almacenes = lista
      if (!lista.some((a) => a.id === almacenId)) elegirAlmacen(lista.find((a) => a.activo)?.id ?? lista[0]?.id ?? null)
    } catch (e) {
      if (!silencioso) error = textoDeError(e)
    }
  }

  let pedido = 0
  async function cargarExistencias(silencioso = false) {
    const id = almacenId
    if (!id) return void (datos = null)
    const mio = ++pedido
    try {
      const d = await fetchExistencias(id, silencioso)
      if (mio === pedido) datos = d
    } catch (e) {
      if (mio === pedido) avisos.error(textoDeError(e))
    }
  }

  async function cargarTodo(silencioso = false) {
    const [camino, reponer] = await Promise.allSettled([fetchEnCamino(silencioso), fetchPorReponer(silencioso)])
    if (camino.status === 'fulfilled') enCamino = camino.value
    if (reponer.status === 'fulfilled') porReponer = reponer.value
  }

  async function refrescar(silencioso = false) {
    cargando = true
    try {
      await Promise.all([cargarAlmacenes(silencioso), cargarExistencias(silencioso), cargarTodo(silencioso)])
      version++
    } finally {
      cargando = false
    }
  }

  async function abrirRegistro(ini: { tipo?: TipoRegistrable; articulo?: number } = {}) {
    if (!datos) return
    if (!articulos.length) {
      try {
        articulos = await fetchArticulos()
      } catch (e) {
        return void avisos.error(textoDeError(e))
      }
    }
    registrando = ini
  }

  function alCambiar() {
    registrando = null
    nivelando = null
    void refrescar(true)
  }

  async function confirmarRecibir() {
    if (!recibiendo) return
    recibiendoEnvio = true
    try {
      const m = await recibir(recibiendo.id, documentoRecibo)
      avisos.exito(`Recibido en ${m.almacen.nombre}: quedan ${cantidad(m.saldo)} ${m.articulo.unidad} de «${m.articulo.nombre}».`)
      recibiendo = null
      void refrescar(true)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      recibiendoEnvio = false
    }
  }

  function verAlmacen(id: number) {
    elegirAlmacen(id)
    elegirPestana('existencias')
  }

  onMount(async () => {
    cargando = true
    await Promise.all([
      cargarAlmacenes(),
      cargarTodo(),
      fetchArticulos().then(
        (a) => (articulos = a),
        () => undefined,
      ),
    ])
    cargando = false
    if (almacenId && !datos) void cargarExistencias()
  })
</script>

{#snippet estado(e: EstadoExistencia)}
  <span class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap {TONO[e]}">{ESTADOS[e].etiqueta}</span>
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !almacenes}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !almacenes.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No tienes almacenes a la vista. Pide que te den acceso al inventario de tu estación o taller.</p>
  {:else}
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex w-full flex-col gap-1 sm:w-[26rem]">
        <span class="text-sm font-medium">Almacén</span>
        <SelectorRelacion opciones={opcionesAlmacen} valor={almacenId === null ? null : String(almacenId)} onelegir={(v) => typeof v === 'string' && v && elegirAlmacen(Number(v))} placeholder="Elige el almacén" limpiable={false} />
      </div>
      <div class="ml-auto flex flex-wrap items-center gap-1">
        {#if acceso.puedeRecurso('Articulo', 'editar')}<Boton variante="quieto" tam="sm" href="/lista/articulo">Artículos</Boton>{/if}
        {#if acceso.puedeRecurso('Almacen', 'editar')}<Boton variante="quieto" tam="sm" href="/lista/almacen">Almacenes</Boton>{/if}
        <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" title="Actualizar" onclick={() => refrescar()} />
        {#if datos && permitidos.length}<Boton variante="principal" icono="add" onclick={() => abrirRegistro()}>Registrar</Boton>{/if}
      </div>
    </div>

    <div class="overflow-x-auto">
      <Segmentado etiqueta="Vista del inventario" opciones={opcionesPestana} valor={pestana} onelegir={elegirPestana} />
    </div>

    {#if pestana === 'existencias'}
      {#if datos && !datos.almacen.activo}
        <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Este almacén está inactivo: no recibe ni envía, solo se cuenta para dejarlo en cero.</p>
      {/if}
      {#if !datos}
        <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
      {:else if !filas.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Este almacén todavía no tiene existencias. Registra una entrada para empezar.</p>
      {:else}
        <div class="overflow-hidden rounded-lg border border-linea bg-papel">
          <div class="hidden grid-cols-[minmax(0,1.6fr)_7rem_7.5rem_8.5rem_5.5rem_6.5rem_7rem_4.5rem] gap-3 border-b border-linea bg-anden px-4 py-2 text-xs font-medium text-tinta-3 @4xl:grid" aria-hidden="true">
            <span>Artículo</span><span class="text-right">Hay</span><span>Estado</span><span>Mín., reorden, máx.</span><span class="text-right">Reponer</span><span class="text-right">Costo prom.</span><span class="text-right">Valor</span><span></span>
          </div>
          <ul class="divide-y divide-linea">
            {#each filas as e (e.id)}
              <li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 @4xl:grid-cols-[minmax(0,1.6fr)_7rem_7.5rem_8.5rem_5.5rem_6.5rem_7rem_4.5rem]">
                <div class="min-w-0">
                  <p class="font-medium {e.articulo.activo === false ? 'text-tinta-3' : ''}">{e.articulo.nombre}</p>
                  <p class="text-xs text-tinta-3">{e.articulo.codigo}{#if e.articulo.categoria}, {e.articulo.categoria}{/if}</p>
                </div>
                <div class="text-right tabular-nums">
                  <p class="font-semibold whitespace-nowrap">{cantidad(e.cantidad)} {e.articulo.unidad}</p>
                  {#if Number(e.enCamino) > 0}<p class="text-xs text-tinta-3">+{cantidad(e.enCamino)} en camino</p>{/if}
                </div>
                <div>{@render estado(e.estado)}</div>
                <p class="text-right text-sm text-tinta-2 tabular-nums @4xl:text-left"><span class="@4xl:sr-only">Niveles </span>{Number(e.minimo) ? cantidad(e.minimo) : '—'}, {cantidad(e.puntoReorden)}, {cantidad(e.maximo)}</p>
                <p class="text-sm tabular-nums @4xl:text-right">{#if Number(e.reponer)}<span class="@4xl:sr-only">Reponer </span><span class="font-semibold">{cantidad(e.reponer)}</span>{/if}</p>
                <p class="text-right text-sm text-tinta-2 tabular-nums"><span class="@4xl:sr-only">Costo </span>{quetzales(e.costoPromedio, true)}</p>
                <p class="text-sm tabular-nums @4xl:text-right"><span class="text-tinta-3 @4xl:sr-only">Valor </span>{quetzales(e.valor)}</p>
                <div class="flex justify-end gap-0.5">
                  {#if datos.almacen.puede.niveles}
                    <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" title="Niveles" aria-label="Niveles de {e.articulo.nombre}" onclick={() => (nivelando = e)}><Icono nombre="tune" tam={19} /></button>
                  {/if}
                  {#if permitidos.length}
                    <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" title="Registrar" aria-label="Registrar {e.articulo.nombre}" onclick={() => abrirRegistro({ articulo: e.articulo.id })}><Icono nombre="add" tam={19} /></button>
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
          <p class="border-t border-linea bg-anden px-4 py-2.5 text-right text-sm">Valor del almacén: <span class="font-semibold tabular-nums">{quetzales(datos.valor)}</span></p>
        </div>
      {/if}
    {:else if pestana === 'en-camino'}
      {#if !enCamino.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No hay envíos en camino desde ni hacia tus almacenes.</p>
      {:else}
        <ul class="flex flex-col gap-2">
          {#each enCamino as m (m.id)}
            <li class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-linea bg-papel p-4">
              <div class="flex min-w-0 flex-col gap-0.5">
                <p class="font-medium">{cantidad(String(-Number(m.cantidad)))} {m.articulo.unidad} de «{m.articulo.nombre}»</p>
                <p class="flex items-center gap-1 text-sm">{m.almacen.nombre} <Icono nombre="arrow-forward" tam={16} class="text-tinta-3" /> {m.destino?.nombre ?? '—'}</p>
                <p class="text-xs text-tinta-3">Salió el {fecha(m.creadoEn)}{#if m.usuario}, lo envió {m.usuario.nombre}{/if}{#if m.documento}, documento {m.documento}{/if}.</p>
                {#if m.motivo}<p class="text-xs text-tinta-3">{m.motivo}</p>{/if}
              </div>
              {#if m.puedeRecibir}
                <Boton icono="move-to-inbox-outline" onclick={() => ((documentoRecibo = ''), (recibiendo = m))}>Recibir</Boton>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {:else if pestana === 'por-reponer'}
      {#if !porReponer.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Nada debajo del mínimo ni en el punto de reorden.</p>
      {:else}
        <ul class="flex flex-col divide-y divide-linea rounded-lg border border-linea bg-papel">
          {#each porReponer as r (r.id)}
            <li class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_7.5rem_9rem]">
              <button type="button" class="justify-self-start text-left text-sm font-medium text-jade hover:underline" onclick={() => verAlmacen(r.almacen.id)}>{nombreAlmacen(r.almacen, variasEmpresas)}</button>
              <div class="justify-self-end @3xl:order-3">{@render estado(r.estado)}</div>
              <p class="min-w-0 @3xl:order-2">{r.articulo.nombre}</p>
              <p class="text-right text-sm tabular-nums @3xl:order-4">{cantidad(r.cantidad)} {r.articulo.unidad}<span class="text-tinta-3">{#if Number(r.minimo)}, mínimo {cantidad(r.minimo)}{/if}</span></p>
              <p class="col-span-2 text-sm tabular-nums @3xl:order-5 @3xl:col-span-1 @3xl:text-right">
                {#if Number(r.reponer)}Reponer <span class="font-semibold">{cantidad(r.reponer)}</span>{/if}{#if Number(r.enCamino)}<span class="text-tinta-3">{Number(r.reponer) ? ', ' : ''}{cantidad(r.enCamino)} en camino</span>{/if}
              </p>
            </li>
          {/each}
        </ul>
      {/if}
    {:else if almacenId}
      {#key almacenId}<Libro almacen={almacenId} articulos={articulosDelLibro} {version} />{/key}
    {/if}
  {/if}
</div>

{#if registrando && datos}
  <Registrar almacen={datos.almacen} {articulos} existencias={datos.filas} inicial={registrando} oncerrar={() => (registrando = null)} onregistrado={alCambiar} />
{/if}
{#if nivelando && datos}
  <Niveles almacen={datos.almacen} existencia={nivelando} oncerrar={() => (nivelando = null)} onguardado={alCambiar} />
{/if}
{#if recibiendo}
  <Dialogo titulo="Recibir el envío" ancho="sm" bind:abierto={() => true, (x) => !x && !recibiendoEnvio && (recibiendo = null)}>
    <div class="flex flex-col gap-3 text-sm">
      <p>Entran {cantidad(String(-Number(recibiendo.cantidad)))} {recibiendo.articulo.unidad} de «{recibiendo.articulo.nombre}» a {recibiendo.destino?.nombre}, al costo con que salieron.</p>
      <p class="text-tinta-2">Si llegó de menos o algo roto, recíbelo y registra después una salida o un conteo con el motivo.</p>
      <Campo etiqueta="Documento o guía (opcional)" para="rec-doc"><input id="rec-doc" class={control} maxlength="80" bind:value={documentoRecibo} /></Campo>
    </div>
    {#snippet pie()}
      <Boton variante="quieto" disabled={recibiendoEnvio} onclick={() => (recibiendo = null)}>Cancelar</Boton>
      <Boton variante="principal" ocupado={recibiendoEnvio} onclick={confirmarRecibir}>Recibir</Boton>
    {/snippet}
  </Dialogo>
{/if}
