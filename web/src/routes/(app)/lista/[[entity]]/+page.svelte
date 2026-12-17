<script lang="ts">
  /**
   * El listado de cualquier catálogo (`/lista/bus-clase`): las columnas que le
   * tocan a quien lo abre (ADR-043), con filtro por columna, orden, páginas,
   * alta, edición y borrado según su permiso. Lo configurado decide además el
   * alto de las filas, si se puede seleccionar para actuar sobre varios y qué
   * columnas se editan en línea. Sin catálogo, quien configura elige cuál abrir.
   */
  import { DropdownMenu } from 'bits-ui'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { tick, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { humanizar } from '#lib/dominio/entidades/formulario.ts'
  import {
    aFiltrosDelServidor,
    anchoDeColumna,
    capacidadesDelListado,
    columnasDe,
    densidadDe,
    direccionDe,
    entidadDeSlug,
    filtroVacio,
    filtrosYOrdenVigentes,
    opcionesDelListado,
    ordenParaPedir,
    seleccionesDe,
    siguienteOrden,
    slugDeEntidad,
    TAM_PAGINA,
    TAMANOS_PAGINA,
    mismoValorDeCelda,
    textoDeCelda,
    valorEditado,
    type Columna,
    type Densidad,
    type RangoFechas,
  } from '#lib/dominio/entidades/listado.ts'
  import type { CollectionPagination, EntitySchema } from '#lib/dominio/entidades/tipos.ts'
  import type { ListOptions } from '#lib/dominio/entidades/configuracion.ts'
  import { normalizar } from '#lib/dominio/texto.ts'
  import { eliminarRegistro, fetchColeccion, fetchConfiguracion, guardarRegistro, olvidarOpciones, type Fila } from '#lib/entidades/api.ts'
  import EditorCelda from '#lib/entidades/EditorCelda.svelte'
  import { esquema } from '#lib/entidades/esquema.svelte.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { guardarVista, vistaDe, type VistaListado } from '#lib/entidades/vistas.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import EnviarPorChat from '#lib/chat/EnviarPorChat.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { etiquetaDeFila } from '#lib/dominio/chat/modelo.ts'
  import { permisosBoleto } from '#lib/boleto/permisos.svelte.ts'
  import { reimprimirBoletos } from '#lib/boleto/reimprimir.ts'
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
  /** Su propio número: `cargar()` mueve `pedido` y, si no, la preparación nunca terminaría. */
  let preparacion = 0
  let espera: ReturnType<typeof setTimeout> | undefined

  // Selección para actuar sobre varios registros a la vez.
  let seleccionando = $state(false)
  let elegidos = $state.raw<Set<string>>(new Set())
  let borrandoVarios = $state(false)
  let anulando = $state.raw<number[] | null>(null)
  let imprimiendo = $state(false)
  let compartiendo = $state(false)
  // Celda en edición (fila y campo) y la que se está guardando.
  let editando = $state.raw<{ fila: string; campo: string } | null>(null)
  let guardandoCelda = $state<string | null>(null)

  const permisos = $derived(
    entidad ? opcionesDelListado(entidad, opcionesLista, { editar: acceso.puedeRecurso(entidad.name, 'editar'), eliminar: acceso.puedeRecurso(entidad.name, 'eliminar') }) : { crear: false, editar: false, eliminar: false },
  )
  const filtrables = $derived(columnas.filter((c) => c.filtrable))
  const activos = $derived(Object.entries(vista.filtros).filter(([, v]) => !filtroVacio(v)).length)
  const titulo = $derived(entidad ? humanizar(entidad.name) : 'Catálogos')
  const tamanos = $derived(opcionesLista?.pageSizes?.length ? opcionesLista.pageSizes : TAMANOS_PAGINA)
  const combina = $derived(entidad?.filterArgs.some((a) => a.name === '_combinar') ?? false)
  const esBoleto = $derived(entidad?.name === 'BoletoAsiento')
  /** Los usuarios se borran de a uno: cada cual muestra lo que depende de él. */
  const borraEnBloque = $derived(permisos.eliminar && entidad?.name !== 'Usuario')
  /** El chat deja compartir registros de esta entidad a este usuario. */
  const compartible = $derived(!!entidad && (chat.recursos ?? []).some((r) => r.tipo === entidad!.name))
  const capacidades = $derived(capacidadesDelListado(opcionesLista, borraEnBloque || esBoleto || compartible))
  const densidad = $derived<Densidad>(vista.densidad ?? densidadDe(opcionesLista))
  const PADDING: Record<Densidad, string> = { compacta: 'py-1.5', normal: 'py-2.5', holgada: 'py-4' }
  const DENSIDADES: Array<{ valor: Densidad; texto: string }> = [
    { valor: 'compacta', texto: 'Compactas' },
    { valor: 'normal', texto: 'Normales' },
    { valor: 'holgada', texto: 'Holgadas' },
  ]
  const editaEnLinea = $derived(capacidades.editarEnLinea && permisos.editar && !seleccionando)
  const todosEnPagina = $derived(filas.length > 0 && filas.every((f) => elegidos.has(idDe(f))))
  /** Las filas elegidas que están en esta página, para nombrar una sola al compartir. */
  const filaElegida = $derived(elegidos.size === 1 ? filas.find((f) => elegidos.has(idDe(f))) : undefined)
  const numerosElegidos = $derived([...elegidos].map((id) => Number(id.split('/').pop())).filter((n) => Number.isInteger(n) && n > 0))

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
    const mio = ++preparacion
    preparando = true
    error = ''
    entidad = null
    filas = []
    paginacion = null
    seleccionando = false
    elegidos = new Set()
    editando = null
    try {
      await esquema.asegurar()
      if (!n) return
      const e = esquema.buscar(n)
      if (!e?.queryCollection) {
        error = 'Este catálogo no existe o no se puede listar.'
        return
      }
      const config = await fetchConfiguracion(e.name)
      if (mio !== preparacion) return
      entidad = e
      columnas = columnasDe(e, config?.collectionFieldConfig ?? [])
      opcionesLista = config?.listOptions ?? null
      if (e.name === 'BoletoAsiento') void permisosBoleto.cargar()
      void chat.cargarRecursos().catch(() => {})
      const v = vistaDe(e.name)
      vista = {
        ...v,
        // Lo que ya no se filtra ni se ordena (cambió la configuración) deja de aplicarse.
        ...filtrosYOrdenVigentes(columnas, v.filtros, v.orden),
        tam: v.tam ?? opcionesLista?.pageSize ?? TAM_PAGINA,
        modo: v.modo ?? (opcionesLista?.filterMode === 'or' ? 'o' : 'y'),
      }
      await cargar()
    } catch (e) {
      if (mio === preparacion) error = textoDeError(e)
    } finally {
      if (mio === preparacion) preparando = false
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

  /** El embudo de una columna: abre los filtros y lleva el foco a su control. */
  async function abrirFiltro(c: Columna) {
    vista.filtrosAbiertos = true
    await tick()
    const ancho = document.getElementById(`filtro-col-${c.campo}`)
    const caja = ancho && ancho.offsetParent !== null ? ancho : document.getElementById(`filtro-${c.campo}`)
    caja?.focus()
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

  // Selección ---------------------------------------------------------------
  function alternarSeleccion() {
    seleccionando = !seleccionando
    elegidos = new Set()
    editando = null
  }
  function elegir(f: Fila, si: boolean) {
    const n = new Set(elegidos)
    if (si) n.add(idDe(f))
    else n.delete(idDe(f))
    elegidos = n
  }
  function elegirPagina(si: boolean) {
    const n = new Set(elegidos)
    for (const f of filas) si ? n.add(idDe(f)) : n.delete(idDe(f))
    elegidos = n
  }

  /** Uno a uno: un registro con dependencias no frena al resto; los que fallan quedan elegidos. */
  async function eliminarElegidos() {
    const e = entidad
    if (!e) return
    ocupado = true
    const fallidos = new Set<string>()
    let ultimo = ''
    for (const id of elegidos) {
      try {
        await eliminarRegistro(e, id)
      } catch (err) {
        fallidos.add(id)
        ultimo = textoDeError(err)
      }
    }
    const hechos = elegidos.size - fallidos.size
    olvidarOpciones(e.name)
    elegidos = fallidos
    ocupado = false
    borrandoVarios = false
    if (hechos) avisos.exito(hechos === 1 ? 'Registro eliminado.' : `${hechos} registros eliminados.`)
    if (fallidos.size) avisos.error(`${fallidos.size === 1 ? 'Uno no se pudo eliminar' : `${fallidos.size} no se pudieron eliminar`}: ${ultimo}`)
    await cargar()
  }

  async function reimprimir() {
    imprimiendo = true
    try {
      const n = await reimprimirBoletos(numerosElegidos)
      avisos.exito(n === 1 ? 'Ticket enviado a imprimir.' : `${n} tickets enviados a imprimir.`)
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo reimprimir.')
    } finally {
      imprimiendo = false
    }
  }

  // Edición en línea ----------------------------------------------------------
  async function guardarCelda(f: Fila, c: Columna, v: unknown) {
    const e = entidad
    editando = null
    if (!e || mismoValorDeCelda(f[c.campo], v)) return
    const clave = `${idDe(f)}:${c.campo}`
    guardandoCelda = clave
    try {
      await guardarRegistro(e, { id: idDe(f), [c.campo]: valorEditado(e, c.campo, v) })
      olvidarOpciones(e.name)
      avisos.exito('Cambio guardado.')
      await cargar()
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo guardar el cambio.')
    } finally {
      if (guardandoCelda === clave) guardandoCelda = null
    }
  }
  const editandoEsta = (f: Fila, c: Columna) => editando?.fila === idDe(f) && editando.campo === c.campo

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

{#snippet celdaEditable(f: Fila, c: Columna)}
  {#if editandoEsta(f, c)}
    <EditorCelda columna={c} valor={f[c.campo]} onguardar={(v) => guardarCelda(f, c, v)} oncancelar={() => (editando = null)} />
  {:else if guardandoCelda === `${idDe(f)}:${c.campo}`}
    <span class="text-tinta-3">Guardando…</span>
  {:else}
    <button
      type="button"
      class="-mx-1 -my-0.5 block w-[calc(100%+0.5rem)] cursor-text rounded px-1 py-0.5 text-left decoration-linea-2 decoration-dashed underline-offset-4 hover:bg-papel hover:underline hover:ring-1 hover:ring-linea-2 {c.tipo === 'numero' ? 'text-right' : ''}"
      aria-label="Editar {c.titulo}"
      title="Editar"
      onclick={() => (editando = { fila: idDe(f), campo: c.campo })}>{@render celda(f, c)}</button>
  {/if}
{/snippet}

{#snippet controlFiltro(c: Columna, fid: string, etiqueta?: string)}
  {@const v = vista.filtros[c.campo]}
  {#if c.tipo === 'relacion'}
    <SelectorRelacion id={fid} destino={c.destino} multiple={c.muchos} buscarEnServidor={c.autocompletar} valor={(v as string | string[] | null) ?? (c.muchos ? [] : null)} placeholder="Cualquiera" onelegir={(x) => filtrar(c.campo, x, true)} />
  {:else if c.tipo === 'booleano'}
    <select id={fid} class={seleccion} aria-label={etiqueta} value={v === undefined || v === null ? '' : String(v)} onchange={(e) => filtrar(c.campo, e.currentTarget.value, true)}>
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
    <input id={fid} class={control} aria-label={etiqueta} placeholder={etiqueta ? 'Filtrar' : undefined} inputmode={c.tipo === 'numero' ? 'numeric' : undefined} value={(v as string) ?? ''} oninput={(e) => filtrar(c.campo, e.currentTarget.value)} />
  {/if}
{/snippet}

{#snippet marca(f: Fila)}
  <input type="checkbox" class="size-4 accent-jade" aria-label="Elegir {textoDeCelda(entidad!, f, columnas[0]?.campo ?? 'id') || `registro ${numeroDe(f)}`}" checked={elegidos.has(idDe(f))} onchange={(e) => elegir(f, e.currentTarget.checked)} />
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
        {#if entidad && filas.length}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger class="hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce @3xl:grid" aria-label="Alto de las filas" title="Alto de las filas"><Icono nombre="density-medium" /></DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} class="z-50 w-48 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
                <DropdownMenu.RadioGroup value={densidad} onValueChange={(v) => (vista.densidad = v as Densidad)}>
                  <DropdownMenu.GroupHeading class="px-3 pt-1 pb-1.5 text-xs text-tinta-3">Filas</DropdownMenu.GroupHeading>
                  {#each DENSIDADES as d (d.valor)}
                    <DropdownMenu.RadioItem value={d.valor} class="flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm text-tinta-2 outline-none data-highlighted:bg-realce data-highlighted:text-tinta">
                      {#snippet children({ checked })}{d.texto}{#if checked}<Icono nombre="check" tam={18} class="text-jade" />{/if}{/snippet}
                    </DropdownMenu.RadioItem>
                  {/each}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          {#if capacidades.seleccionar}
            <Boton variante={seleccionando ? 'normal' : 'quieto'} icono="checklist" onclick={alternarSeleccion}>{seleccionando ? 'Listo' : 'Seleccionar'}</Boton>
          {/if}
        {/if}
        <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={cargar}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
        {#if permisos.crear}<Boton variante="principal" icono="add" href="/form/{slug}">Nuevo</Boton>{/if}
      </div>
    </header>

    {#if entidad && vista.filtrosAbiertos && filtrables.length}
      <!-- En pantallas anchas los filtros van en la cabecera de la tabla, bajo cada columna. -->
      <section aria-label="Filtros" class="rounded-lg border border-linea bg-papel p-4 {activos ? '' : '@3xl:hidden'}">
        <div class="grid grid-cols-1 gap-4 @xl:grid-cols-2 @3xl:hidden">
          {#each filtrables as c (c.campo)}
            {@const fid = `filtro-${c.campo}`}
            <div class="flex flex-col gap-1.5">
              <label for={fid} class="text-sm font-medium text-tinta-2">{c.titulo}</label>
              {@render controlFiltro(c, fid)}
            </div>
          {/each}
        </div>
        {#if activos}
          <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-linea pt-3 @3xl:mt-0 @3xl:border-0 @3xl:pt-0">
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
        {#if seleccionando}
          <div class="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-asfalto px-3 py-2 text-sm text-anden shadow-lg" role="region" aria-label="Seleccionados">
            <label class="flex items-center gap-2 pr-2 @3xl:hidden">
              <input type="checkbox" class="size-4 accent-jade" checked={todosEnPagina} onchange={(e) => elegirPagina(e.currentTarget.checked)} />Toda la página
            </label>
            <span class="pr-2 tabular-nums" aria-live="polite">{elegidos.size === 0 ? 'Elige los registros' : elegidos.size === 1 ? '1 elegido' : `${elegidos.size} elegidos`}</span>
            {#if elegidos.size}
              <button type="button" class="rounded-md px-2 py-1 text-anden/80 hover:bg-white/10 hover:text-anden" onclick={() => (elegidos = new Set())}>Quitar selección</button>
              <span class="flex-1"></span>
              {#if compartible}
                <button type="button" class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-white/10" onclick={() => (compartiendo = true)}><Icono nombre="forum-outline" tam={18} />Enviar por chat</button>
              {/if}
              {#if esBoleto}
                <button type="button" class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-white/10 disabled:opacity-50" disabled={imprimiendo} onclick={reimprimir}><Icono nombre="print-outline" tam={18} />{imprimiendo ? 'Imprimiendo…' : 'Reimprimir ticket'}</button>
                {#if permisosBoleto.reasignar}<button type="button" class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-white/10" onclick={() => goto(`/venta?reasignar=${numerosElegidos.join(',')}`)}><Icono nombre="swap-horiz" tam={18} />Reasignar</button>{/if}
                {#if permisosBoleto.anular}<button type="button" class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-white/10" onclick={() => (anulando = numerosElegidos)}><Icono nombre="block" tam={18} />Anular</button>{/if}
              {/if}
              {#if borraEnBloque}
                <button type="button" class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-rojo-suave hover:bg-white/10" onclick={() => (borrandoVarios = true)}><Icono nombre="delete-outline" tam={18} />Eliminar</button>
              {/if}
            {/if}
          </div>
        {/if}

        <!-- Pantallas anchas: tabla. -->
        <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @3xl:block {cargando ? 'opacity-60' : ''}">
          <table class="w-full border-collapse text-sm">
            <thead class="sticky top-0 bg-papel">
              <tr class="border-b border-linea-2 text-left">
                {#if seleccionando}
                  <th scope="col" class="w-10 pl-3"><input type="checkbox" class="size-4 accent-jade" aria-label="Elegir toda la página" checked={todosEnPagina} onchange={(e) => elegirPagina(e.currentTarget.checked)} /></th>
                {/if}
                {#each columnas as c (c.campo)}
                  {@const d = direccionDe(vista.orden, c.campo)}
                  <th scope="col" class="px-3 py-2.5 font-medium text-tinta-2" aria-sort={d === 'asc' ? 'ascending' : d === 'desc' ? 'descending' : undefined} style:width={anchoDeColumna(c.ancho)}>
                    <span class="inline-flex items-center gap-0.5">
                      {#if c.ordenable}
                        <button
                          type="button"
                          class="group -mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-tinta {d ? 'text-tinta' : ''}"
                          aria-label="{c.titulo}: {d === 'asc' ? 'de menor a mayor, pulsa para invertir' : d === 'desc' ? 'de mayor a menor, pulsa para quitar el orden' : 'pulsa para ordenar'}"
                          title={d === 'desc' ? 'Quitar el orden' : d === 'asc' ? 'De mayor a menor' : 'Ordenar'}
                          onclick={() => ordenar(c)}>
                          {c.titulo}<Icono nombre={d === 'desc' ? 'arrow-downward' : d === 'asc' ? 'arrow-upward' : 'swap-vert'} tam={16} class={d ? 'text-jade' : 'text-tinta-3 group-hover:text-tinta-2'} />
                        </button>
                      {:else}{c.titulo}{/if}
                      {#if c.filtrable}
                        {@const conFiltro = !filtroVacio(vista.filtros[c.campo])}
                        <button
                          type="button"
                          class="grid size-7 place-items-center rounded hover:bg-realce {conFiltro ? 'text-jade' : 'text-tinta-3 hover:text-tinta-2'}"
                          aria-label="Filtrar por {c.titulo}"
                          title={conFiltro ? 'Filtrado' : 'Filtrar'}
                          onclick={() => abrirFiltro(c)}><Icono nombre={conFiltro ? 'filter-alt' : 'filter-alt-outline'} tam={16} /></button>
                      {/if}
                    </span>
                  </th>
                {/each}
                {#if permisos.editar || permisos.eliminar}<th scope="col" class="w-24"><span class="sr-only">Acciones</span></th>{/if}
              </tr>
              {#if vista.filtrosAbiertos && filtrables.length}
                <tr class="border-b border-linea-2 bg-papel" aria-label="Filtros por columna">
                  {#if seleccionando}<td></td>{/if}
                  {#each columnas as c (c.campo)}
                    <td class="px-2 py-2 align-top font-normal">
                      {#if c.filtrable}{@render controlFiltro(c, `filtro-col-${c.campo}`, `Filtrar ${c.titulo}`)}{/if}
                    </td>
                  {/each}
                  {#if permisos.editar || permisos.eliminar}<td></td>{/if}
                </tr>
              {/if}
            </thead>
            <tbody>
              {#each filas as f, i (idDe(f) || i)}
                <tr class="border-b border-linea last:border-0 hover:bg-realce/60 {seleccionando && elegidos.has(idDe(f)) ? 'bg-jade-suave/60' : ''}">
                  {#if seleccionando}<td class="w-10 pl-3 align-top {PADDING[densidad]}">{@render marca(f)}</td>{/if}
                  {#each columnas as c, j (c.campo)}
                    <td class="px-3 align-top {PADDING[densidad]} {c.tipo === 'numero' ? 'text-right tabular-nums' : ''} {j === 0 ? 'font-medium' : ''}">
                      {#if j === 0 && permisos.editar && !seleccionando}<a href={enlaceEditar(f)} class="hover:text-jade hover:underline">{@render celda(f, c)}</a>
                      {:else if j > 0 && editaEnLinea && c.editable}{@render celdaEditable(f, c)}
                      {:else}{@render celda(f, c)}{/if}
                    </td>
                  {/each}
                  {#if permisos.editar || permisos.eliminar}
                    <td class="px-2 py-1 text-right"><div class="flex justify-end {seleccionando ? 'invisible' : ''}">{@render acciones(f)}</div></td>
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
              <li class="rounded-lg border bg-papel p-3 {seleccionando && elegidos.has(idDe(f)) ? 'border-jade' : 'border-linea'}">
                <div class="flex items-start justify-between gap-2">
                  {#if seleccionando}<span class="pt-2">{@render marca(f)}</span>{/if}
                  <p class="min-w-0 flex-1 pt-1.5 font-semibold">
                    {#if permisos.editar}<a href={enlaceEditar(f)} class="hover:text-jade">{@render celda(f, columnas[0]!)}</a>{:else}{@render celda(f, columnas[0]!)}{/if}
                  </p>
                  {#if !seleccionando}<div class="flex shrink-0">{@render acciones(f)}</div>{/if}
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

{#if borrandoVarios && entidad}
  <Confirmar titulo={elegidos.size === 1 ? '¿Eliminar el registro elegido?' : `¿Eliminar ${elegidos.size} registros?`} accion="Eliminar" variante="peligro" {ocupado} onaceptar={eliminarElegidos} oncerrar={() => (borrandoVarios = false)}>
    <p>Se eliminan de {titulo.toLowerCase()} uno por uno. Los que tengan registros que dependen de ellos se quedan y siguen elegidos. No se puede deshacer.</p>
  </Confirmar>
{/if}

{#if anulando}
  <AnularDialogo ids={anulando} oncerrar={() => (anulando = null)} onlisto={() => ((anulando = null), (elegidos = new Set()), cargar())} />
{/if}

{#if compartiendo && entidad}
  <EnviarPorChat
    referencias={numerosElegidos.map((id) => ({ tipo: entidad!.name, id }))}
    etiqueta={filaElegida ? etiquetaDeFila(filaElegida, Number(numeroDe(filaElegida)), entidad.name) : undefined}
    onenviado={() => ((seleccionando = false), (elegidos = new Set()))}
    oncerrar={() => (compartiendo = false)} />
{/if}
