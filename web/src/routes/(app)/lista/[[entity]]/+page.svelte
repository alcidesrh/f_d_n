<script lang="ts">
  /**
   * El listado de cualquier catálogo (`/lista/bus-clase`): las columnas que le
   * tocan a quien lo abre (ADR-043), con filtro por columna, orden, páginas,
   * alta, edición y borrado según su permiso. Sin catálogo, quien configura
   * elige cuál abrir.
   */
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { humanizar } from '#lib/dominio/entidades/formulario.ts'
  import {
    aFiltrosDelServidor,
    columnasDe,
    direccionDe,
    entidadDeSlug,
    filtroVacio,
    opcionesDelListado,
    ordenParaPedir,
    seleccionesDe,
    siguienteOrden,
    slugDeEntidad,
    TAM_PAGINA,
    TAMANOS_PAGINA,
    textoDeCelda,
    type Columna,
    type RangoFechas,
  } from '#lib/dominio/entidades/listado.ts'
  import type { CollectionPagination, EntitySchema } from '#lib/dominio/entidades/tipos.ts'
  import type { ListOptions } from '#lib/dominio/entidades/configuracion.ts'
  import { normalizar } from '#lib/dominio/texto.ts'
  import { eliminarRegistro, fetchColeccion, fetchConfiguracion, olvidarOpciones, type Fila } from '#lib/entidades/api.ts'
  import { esquema } from '#lib/entidades/esquema.svelte.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { guardarVista, vistaDe, type VistaListado } from '#lib/entidades/vistas.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import CambiarClave from '#lib/usuario/CambiarClave.svelte'
  import EliminarUsuario from '#lib/usuario/EliminarUsuario.svelte'
  import Suplantar from '#lib/usuario/Suplantar.svelte'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  const slug = $derived(page.params.entity ?? '')
  const nombre = $derived(slug ? entidadDeSlug(slug) : '')
  const puedeElegir = $derived(acceso.puede('config.editar'))

  let entidad = $state.raw<EntitySchema | null>(null)
  let columnas = $state.raw<Columna[]>([])
  let opcionesLista = $state.raw<ListOptions | null>(null)
  let filas = $state.raw<Fila[]>([])
  let paginacion = $state.raw<CollectionPagination | null>(null)
  let vista = $state<VistaListado>(vistaDe(''))
  let preparando = $state(true)
  let cargando = $state(false)
  let error = $state('')
  let borrando = $state.raw<Fila | null>(null)
  /** Acción propia abierta sobre una fila (usuarios: contraseña y suplantar; salidas y boletos: bitácora). */
  let accion = $state.raw<{ tipo: 'clave' | 'suplantar' | 'bitacora'; fila: Fila } | null>(null)
  let ocupado = $state(false)
  let buscarCatalogo = $state('')
  let pedido = 0
  let espera: ReturnType<typeof setTimeout> | undefined

  const permisos = $derived(
    entidad ? opcionesDelListado(entidad, opcionesLista, { editar: acceso.puedeRecurso(entidad.name, 'editar'), eliminar: acceso.puedeRecurso(entidad.name, 'eliminar') }) : { crear: false, editar: false, eliminar: false },
  )
  const filtrables = $derived(columnas.filter((c) => c.filtrable))
  const activos = $derived(Object.entries(vista.filtros).filter(([, v]) => !filtroVacio(v)).length)
  const titulo = $derived(entidad ? humanizar(entidad.name) : 'Catálogos')
  const tamanos = $derived(opcionesLista?.pageSizes?.length ? opcionesLista.pageSizes : TAMANOS_PAGINA)
  const combina = $derived(entidad?.filterArgs.some((a) => a.name === '_combinar') ?? false)

  const catalogos = $derived.by(() => {
    const q = normalizar(buscarCatalogo.trim())
    return Object.values(esquema.entidades)
      .filter((e) => e.queryCollection && (!q || normalizar(humanizar(e.name)).includes(q)))
      .map((e) => ({ nombre: e.name, titulo: humanizar(e.name) }))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))
  })

  // Al cambiar de catálogo: la metadata, la configuración y la primera página.
  $effect(() => {
    const n = nombre
    untrack(() => preparar(n))
  })

  async function preparar(n: string) {
    const mio = ++pedido
    preparando = true
    error = ''
    entidad = null
    filas = []
    paginacion = null
    try {
      await esquema.asegurar()
      if (!n) return
      const e = esquema.buscar(n)
      if (!e?.queryCollection) {
        error = 'Este catálogo no existe o no se puede listar.'
        return
      }
      const config = await fetchConfiguracion(e.name)
      if (mio !== pedido) return
      entidad = e
      columnas = columnasDe(e, config?.collectionFieldConfig ?? [])
      opcionesLista = config?.listOptions ?? null
      const v = vistaDe(e.name)
      vista = { ...v, tam: v.tam ?? opcionesLista?.pageSize ?? TAM_PAGINA, modo: v.modo ?? (opcionesLista?.filterMode === 'or' ? 'o' : 'y') }
      await cargar()
    } catch (e) {
      if (mio === pedido) error = textoDeError(e)
    } finally {
      if (mio === pedido) preparando = false
    }
  }

  async function cargar() {
    const e = entidad
    if (!e) return
    guardarVista(e.name, $state.snapshot(vista) as VistaListado)
    const mio = ++pedido
    cargando = true
    error = ''
    const campos = [...new Set(['id', ...columnas.map((c) => c.campo)])]
    try {
      const r = await fetchColeccion(e, {
        currentPage: vista.pagina,
        itemsPerPage: vista.tam ?? TAM_PAGINA,
        filters: aFiltrosDelServidor(e, vista.filtros, vista.modo),
        order: ordenParaPedir(e, vista.orden),
        fields: campos,
        selections: seleccionesDe(e.name, campos),
      })
      if (mio !== pedido) return
      // Una página que quedó vacía (se borró lo último) vuelve a la anterior.
      if (r.filas.length === 0 && vista.pagina > 1 && r.paginacion && vista.pagina > r.paginacion.lastPage) {
        vista.pagina = Math.max(1, r.paginacion.lastPage)
        return cargar()
      }
      filas = r.filas
      paginacion = r.paginacion
    } catch (err) {
      if (mio !== pedido) return
      error = err instanceof HttpError && err.status === 403 ? 'Tu usuario no puede ver este catálogo.' : textoDeError(err)
    } finally {
      if (mio === pedido) cargando = false
    }
  }

  function filtrar(campo: string, v: unknown, inmediato = false) {
    vista.filtros = { ...vista.filtros, [campo]: v }
    vista.pagina = 1
    clearTimeout(espera)
    if (inmediato) void cargar()
    else espera = setTimeout(cargar, 400)
  }

  function quitarFiltros() {
    vista.filtros = {}
    vista.pagina = 1
    void cargar()
  }

  function ordenar(c: Columna) {
    if (!c.ordenable) return
    vista.orden = siguienteOrden(vista.orden, c.campo)
    vista.pagina = 1
    void cargar()
  }

  function irA(p: number) {
    vista.pagina = p
    void cargar()
  }

  const idDe = (f: Fila) => String(f.id ?? '')
  const numeroDe = (f: Fila) => idDe(f).split('/').pop() ?? ''
  const enlaceEditar = (f: Fila) => `/form/${slug}/${numeroDe(f)}`
  const esUsuario = $derived(entidad?.name === 'Usuario')
  const bitacoraDe = $derived(entidad?.name === 'Salida' ? ('salida' as const) : entidad?.name === 'BoletoAsiento' ? ('boleto' as const) : null)
  const puedeSuplantar = $derived(acceso.puede('iam.suplantar'))
  const verAccesos = $derived(acceso.puede('iam.ver'))
  const puedeConfigurar = $derived(acceso.puede('config.editar'))

  async function eliminar() {
    const e = entidad
    const f = borrando
    if (!e || !f) return
    ocupado = true
    try {
      await eliminarRegistro(e, idDe(f))
      olvidarOpciones(e.name)
      avisos.exito('Registro eliminado.')
      borrando = null
      await cargar()
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      ocupado = false
    }
  }

  const desde = $derived(paginacion ? (paginacion.currentPage - 1) * paginacion.itemsPerPage + 1 : 1)
  const hasta = $derived(paginacion ? desde + filas.length - 1 : filas.length)
  const total = $derived(paginacion?.totalCount ?? filas.length)
</script>

<svelte:head><title>{titulo} · Fuentes del Norte</title></svelte:head>

{#snippet celda(f: Fila, c: Columna)}
  {#if c.tipo === 'booleano'}
    {#if f[c.campo] === true}<Icono nombre="check-circle" tam={18} class="text-jade" /><span class="sr-only">Sí</span>
    {:else if f[c.campo] === false}<span class="text-tinta-3">No</span>{/if}
  {:else}
    {@const t = textoDeCelda(entidad!, f, c.campo)}
    {#if t}{t}{:else}<span class="text-tinta-3">—</span>{/if}
  {/if}
{/snippet}

{#snippet acciones(f: Fila)}
  {#if esUsuario}
    {#if verAccesos}<a href="/configuracion/usuarios/{numeroDe(f)}/accesos" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta" aria-label="Accesos: roles y alcance" title="Accesos: roles y alcance"><Icono nombre="shield-person-outline" tam={20} /></a>{/if}
    {#if permisos.editar}<button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta" aria-label="Cambiar contraseña" title="Cambiar contraseña" onclick={() => (accion = { tipo: 'clave', fila: f })}><Icono nombre="password" tam={20} /></button>{/if}
    {#if puedeSuplantar}<button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta" aria-label="Entrar como este usuario" title="Entrar como este usuario" onclick={() => (accion = { tipo: 'suplantar', fila: f })}><Icono nombre="switch-account" tam={20} /></button>{/if}
  {/if}
  {#if bitacoraDe}
    <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta" aria-label="Bitácora" title="Bitácora" onclick={() => (accion = { tipo: 'bitacora', fila: f })}><Icono nombre="history" tam={20} /></button>
  {/if}
  {#if permisos.editar}
    <a href={enlaceEditar(f)} class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta" aria-label="Editar" title="Editar"><Icono nombre="edit-outline" tam={20} /></a>
  {/if}
  {#if permisos.eliminar}
    <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-rojo-suave hover:text-rojo" aria-label="Eliminar" title="Eliminar" onclick={() => (borrando = f)}><Icono nombre="delete-outline" tam={20} /></button>
  {/if}
{/snippet}

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-4 px-4 pt-5 pb-6 lg:px-8">
  {#if !nombre}
    <header class="flex flex-col gap-1">
      <h1 class="letrero text-3xl font-bold">Catálogos</h1>
      <p class="text-sm text-tinta-2">Elige el catálogo que quieres consultar o editar.</p>
    </header>
    {#if !puedeElegir}
      <p class="text-tinta-2">Abre un catálogo desde el menú.</p>
    {:else}
      <div class="relative max-w-md">
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input class="{control} pl-9" placeholder="Buscar catálogo" aria-label="Buscar catálogo" bind:value={buscarCatalogo} />
      </div>
      {#if preparando}
        <p class="text-sm text-tinta-2">Cargando catálogos…</p>
      {:else if error}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
      {:else}
        <ul class="grid grid-cols-1 gap-x-6 @md:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
          {#each catalogos as c (c.nombre)}
            <li class="border-b border-linea">
              <a href="/lista/{slugDeEntidad(c.nombre)}" class="flex items-center justify-between gap-2 py-2.5 hover:text-jade">
                <span>{c.titulo}</span><Icono nombre="chevron-right" tam={18} class="text-tinta-3" />
              </a>
            </li>
          {:else}
            <li class="py-2 text-sm text-tinta-2">Ningún catálogo coincide.</li>
          {/each}
        </ul>
      {/if}
    {/if}
  {:else}
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        {#if puedeElegir}<a href="/lista" class="text-sm text-tinta-2 hover:text-jade">Catálogos</a>{/if}
        <h1 class="letrero text-3xl font-bold">{titulo}</h1>
        {#if entidad && !preparando}
          <p class="text-sm text-tinta-2" aria-live="polite">
            {#if total === 0}Sin registros{:else if paginacion && paginacion.lastPage > 1}{desde} a {hasta} de {total} registros{:else}{total} {total === 1 ? 'registro' : 'registros'}{/if}{#if activos}, con {activos} {activos === 1 ? 'filtro' : 'filtros'}{/if}
          </p>
        {/if}
      </div>
      <div class="flex items-center gap-2">
        {#if esUsuario && verAccesos}<Boton variante="quieto" icono="shield-person-outline" href="/configuracion/accesos">¿Quién puede?</Boton>{/if}
        {#if entidad?.name === 'Role' && verAccesos}<Boton variante="quieto" icono="badge-outline" href="/configuracion/roles">Editar roles y capacidades</Boton>{/if}
        {#if entidad && puedeConfigurar}<a href="/configuracion/entidades/{slug}" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Configurar columnas y formulario" title="Configurar columnas y formulario"><Icono nombre="tune" /></a>{/if}
        {#if filtrables.length}
          <Boton variante={vista.filtrosAbiertos ? 'normal' : 'quieto'} icono="filter-list" onclick={() => (vista.filtrosAbiertos = !vista.filtrosAbiertos)}>
            Filtros{#if activos}<span class="ml-1 rounded-full bg-tinta px-1.5 text-xs text-papel">{activos}</span>{/if}
          </Boton>
        {/if}
        <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={cargar}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
        {#if permisos.crear}<Boton variante="principal" icono="add" href="/form/{slug}">Nuevo</Boton>{/if}
      </div>
    </header>

    {#if entidad && vista.filtrosAbiertos && filtrables.length}
      <section aria-label="Filtros" class="rounded-lg border border-linea bg-papel p-4">
        <div class="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-4">
          {#each filtrables as c (c.campo)}
            {@const v = vista.filtros[c.campo]}
            {@const fid = `filtro-${c.campo}`}
            <div class="flex flex-col gap-1.5">
              <label for={fid} class="text-sm font-medium text-tinta-2">{c.titulo}</label>
              {#if c.tipo === 'relacion'}
                <SelectorRelacion id={fid} destino={c.destino} multiple={c.muchos} valor={(v as string | string[] | null) ?? (c.muchos ? [] : null)} placeholder="Cualquiera" onelegir={(x) => filtrar(c.campo, x, true)} />
              {:else if c.tipo === 'booleano'}
                <select id={fid} class={seleccion} value={v === undefined || v === null ? '' : String(v)} onchange={(e) => filtrar(c.campo, e.currentTarget.value, true)}>
                  <option value="">Cualquiera</option><option value="true">Sí</option><option value="false">No</option>
                </select>
              {:else if c.tipo === 'fecha'}
                {@const r = (v as RangoFechas | undefined) ?? {}}
                <div class="flex items-center gap-2">
                  <input id={fid} type="date" class={control} aria-label="{c.titulo}, desde" value={r.desde ?? ''} onchange={(e) => filtrar(c.campo, { ...r, desde: e.currentTarget.value || undefined }, true)} />
                  <span class="text-tinta-3">a</span>
                  <input type="date" class={control} aria-label="{c.titulo}, hasta" min={r.desde} value={r.hasta ?? ''} onchange={(e) => filtrar(c.campo, { ...r, hasta: e.currentTarget.value || undefined }, true)} />
                </div>
              {:else}
                <input id={fid} class={control} inputmode={c.tipo === 'numero' ? 'numeric' : undefined} value={(v as string) ?? ''} oninput={(e) => filtrar(c.campo, e.currentTarget.value)} />
              {/if}
            </div>
          {/each}
        </div>
        {#if activos}
          <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-linea pt-3">
            {#if activos > 1 && combina}
              <Segmentado etiqueta="Cómo se combinan los filtros" opciones={[{ id: 'y', nombre: 'Que cumplan todos' }, { id: 'o', nombre: 'Que cumplan alguno' }]} valor={vista.modo} onelegir={(m) => ((vista.modo = m as 'y' | 'o'), (vista.pagina = 1), cargar())} />
            {/if}
            <Boton variante="quieto" tam="sm" icono="filter-alt-off-outline" onclick={quitarFiltros}>Quitar filtros</Boton>
          </div>
        {/if}
      </section>
    {/if}

    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
    {:else if preparando}
      <div class="flex flex-col gap-2" aria-hidden="true">
        {#each [0, 1, 2, 3, 4] as i (i)}<div class="h-12 animate-pulse rounded-md bg-realce"></div>{/each}
      </div>
    {:else if entidad}
      {#if filas.length === 0 && !cargando}
        <div class="flex flex-col items-start gap-3 rounded-lg border border-dashed border-linea-2 p-6">
          <Icono nombre={activos ? 'filter-alt-off-outline' : 'inbox-outline'} tam={28} class="text-tinta-3" />
          <p class="text-tinta-2">{activos ? 'Ningún registro coincide con los filtros.' : 'Este catálogo todavía no tiene registros.'}</p>
          {#if activos}<Boton variante="quieto" onclick={quitarFiltros}>Quitar filtros</Boton>{:else if permisos.crear}<Boton href="/form/{slug}" icono="add">Agregar el primero</Boton>{/if}
        </div>
      {:else}
        <!-- Pantallas anchas: tabla. -->
        <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @3xl:block {cargando ? 'opacity-60' : ''}">
          <table class="w-full border-collapse text-sm">
            <thead class="sticky top-0 bg-papel">
              <tr class="border-b border-linea-2 text-left">
                {#each columnas as c (c.campo)}
                  {@const d = direccionDe(vista.orden, c.campo)}
                  <th scope="col" class="px-3 py-2.5 font-medium text-tinta-2" aria-sort={d === 'asc' ? 'ascending' : d === 'desc' ? 'descending' : undefined} style:width={c.ancho && /^\d/.test(c.ancho) ? c.ancho : undefined}>
                    {#if c.ordenable}
                      <button type="button" class="group -mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-tinta {d ? 'text-tinta' : ''}" onclick={() => ordenar(c)}>
                        {c.titulo}<Icono nombre={d === 'desc' ? 'arrow-downward' : 'arrow-upward'} tam={16} class={d ? '' : 'opacity-0 group-hover:opacity-40'} />
                      </button>
                    {:else}{c.titulo}{/if}
                  </th>
                {/each}
                {#if permisos.editar || permisos.eliminar}<th scope="col" class="w-24"><span class="sr-only">Acciones</span></th>{/if}
              </tr>
            </thead>
            <tbody>
              {#each filas as f, i (idDe(f) || i)}
                <tr class="border-b border-linea last:border-0 hover:bg-realce/60">
                  {#each columnas as c, j (c.campo)}
                    <td class="px-3 py-2.5 align-top {c.tipo === 'numero' ? 'text-right tabular-nums' : ''} {j === 0 ? 'font-medium' : ''}">
                      {#if j === 0 && permisos.editar}<a href={enlaceEditar(f)} class="hover:text-jade hover:underline">{@render celda(f, c)}</a>{:else}{@render celda(f, c)}{/if}
                    </td>
                  {/each}
                  {#if permisos.editar || permisos.eliminar}
                    <td class="px-2 py-1 text-right"><div class="flex justify-end">{@render acciones(f)}</div></td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <!-- Pantallas angostas: una tarjeta por registro. -->
        <div class="flex flex-col gap-3 @3xl:hidden">
          {#if columnas.some((c) => c.ordenable)}
            {@const actual = columnas.find((c) => direccionDe(vista.orden, c.campo))}
            <div class="flex items-center gap-2">
              <label for="orden-movil" class="text-sm text-tinta-2">Ordenar por</label>
              <select
                id="orden-movil"
                class="{seleccion} h-9 w-auto flex-1"
                value={actual ? `${actual.campo}:${direccionDe(vista.orden, actual.campo)}` : ''}
                onchange={(e) => {
                  const [campo, dir] = e.currentTarget.value.split(':')
                  vista.orden = campo ? [{ [campo]: dir === 'desc' ? 'DESC' : 'ASC' }] : []
                  vista.pagina = 1
                  cargar()
                }}>
                <option value="">Sin orden</option>
                {#each columnas.filter((c) => c.ordenable) as c (c.campo)}
                  <option value="{c.campo}:asc">{c.titulo}, de menor a mayor</option>
                  <option value="{c.campo}:desc">{c.titulo}, de mayor a menor</option>
                {/each}
              </select>
            </div>
          {/if}
          <ul class="flex flex-col gap-2 {cargando ? 'opacity-60' : ''}">
            {#each filas as f, i (idDe(f) || i)}
              <li class="rounded-lg border border-linea bg-papel p-3">
                <div class="flex items-start justify-between gap-2">
                  <p class="min-w-0 pt-1.5 font-semibold">
                    {#if permisos.editar}<a href={enlaceEditar(f)} class="hover:text-jade">{@render celda(f, columnas[0]!)}</a>{:else}{@render celda(f, columnas[0]!)}{/if}
                  </p>
                  <div class="flex shrink-0">{@render acciones(f)}</div>
                </div>
                {#if columnas.length > 1}
                  <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                    {#each columnas.slice(1) as c (c.campo)}
                      <div class="min-w-0"><dt class="text-xs text-tinta-3">{c.titulo}</dt><dd class="truncate">{@render celda(f, c)}</dd></div>
                    {/each}
                  </dl>
                {/if}
              </li>
            {/each}
          </ul>
        </div>

        {#if paginacion}
          <nav aria-label="Páginas" class="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div class="flex items-center gap-2">
              <label for="tam-pagina" class="text-tinta-2">Por página</label>
              <select id="tam-pagina" class="{seleccion} h-9 w-20" value={String(vista.tam)} onchange={(e) => ((vista.tam = Number(e.currentTarget.value)), (vista.pagina = 1), cargar())}>
                {#each tamanos as t (t)}<option value={String(t)}>{t}</option>{/each}
              </select>
            </div>
            {#if paginacion.lastPage > 1}
              <div class="flex items-center gap-1">
                <button type="button" class="grid size-9 place-items-center rounded-md border border-linea-2 hover:bg-realce disabled:opacity-40" aria-label="Primera página" disabled={paginacion.currentPage <= 1} onclick={() => irA(1)}><Icono nombre="first-page" /></button>
                <button type="button" class="grid size-9 place-items-center rounded-md border border-linea-2 hover:bg-realce disabled:opacity-40" aria-label="Página anterior" disabled={paginacion.currentPage <= 1} onclick={() => irA(paginacion!.currentPage - 1)}><Icono nombre="chevron-left" /></button>
                <span class="px-2 tabular-nums">Página {paginacion.currentPage} de {paginacion.lastPage}</span>
                <button type="button" class="grid size-9 place-items-center rounded-md border border-linea-2 hover:bg-realce disabled:opacity-40" aria-label="Página siguiente" disabled={!paginacion.hasNextPage} onclick={() => irA(paginacion!.currentPage + 1)}><Icono nombre="chevron-right" /></button>
                <button type="button" class="grid size-9 place-items-center rounded-md border border-linea-2 hover:bg-realce disabled:opacity-40" aria-label="Última página" disabled={!paginacion.hasNextPage} onclick={() => irA(paginacion!.lastPage)}><Icono nombre="last-page" /></button>
              </div>
            {/if}
          </nav>
        {/if}
      {/if}
    {/if}
  {/if}
</div>

{#if accion?.tipo === 'clave'}
  <CambiarClave usuario={accion.fila} oncerrar={() => (accion = null)} />
{:else if accion?.tipo === 'suplantar'}
  <Suplantar usuario={accion.fila} oncerrar={() => (accion = null)} />
{:else if accion?.tipo === 'bitacora' && bitacoraDe}
  <BitacoraDialogo tipo={bitacoraDe} id={Number(numeroDe(accion.fila))} oncerrar={() => (accion = null)} />
{/if}

{#if borrando && esUsuario}
  <EliminarUsuario usuario={borrando} oncerrar={() => (borrando = null)} onlisto={() => ((borrando = null), olvidarOpciones('Usuario'), cargar())} />
{:else if borrando && entidad}
  <Confirmar titulo="¿Eliminar este registro?" accion="Eliminar" variante="peligro" {ocupado} onaceptar={eliminar} oncerrar={() => (borrando = null)}>
    <p>Se elimina <strong class="text-tinta">{textoDeCelda(entidad, borrando, columnas[0]?.campo ?? 'id') || `el registro ${numeroDe(borrando)}`}</strong> de {titulo.toLowerCase()}. No se puede deshacer.</p>
  </Confirmar>
{/if}
