<script lang="ts">
  /**
   * Menús de navegación (ADR-018, ADR-049). «Menús»: la lista de menús; el
   * menú abierto con su nombre, a quién se muestra y su árbol; y los ítems
   * que todavía no están en él. Cada usuario ve solo los ítems que puede
   * abrir: los roles del menú solo acotan. «Dónde se muestran»: qué menús van
   * en cada parte del armazón y en qué orden.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import { flatten, liftRow, rowKey, toTree, type OutlineRow } from '#lib/dominio/esquema/outline.ts'
  import { AREAS_MENU, destinoDe, distribucionVacia, idDeIri, sinMenu, type BorradorItem, type DistribucionDto, type ItemMenuDto, type MenuDto, type RolDto, type RutaDto } from '#lib/dominio/menus/editor.ts'
  import type { Area } from '#lib/estado/menus.svelte.ts'
  import { menus as menusDelUsuario } from '#lib/estado/menus.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import * as api from '#lib/menus/api.ts'
  import ItemDialogo from '#lib/menus/ItemDialogo.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import ElegirVarios from '#lib/ui/ElegirVarios.svelte'
  import Esquema from '#lib/ui/Esquema.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let pestana = $state<'menus' | 'areas'>('menus')
  let cargando = $state(true)
  let error = $state('')
  let guardando = $state(false)

  let lista = $state.raw<MenuDto[]>([])
  let items = $state.raw<ItemMenuDto[]>([])
  let roles = $state.raw<RolDto[]>([])
  let rutas = $state.raw<RutaDto[]>([])

  let menuId = $state<number | null>(null)
  let filas = $state.raw<OutlineRow[]>([])
  let huellaArbol = $state('')
  let cargandoArbol = $state(false)
  /** Nombre y roles del menú abierto (o de uno nuevo, sin `id`). */
  let borrador = $state<{ id?: string; nombre: string; roles: number[] } | null>(null)
  let huellaBorrador = $state('')

  let distribucion = $state<DistribucionDto>(distribucionVacia())
  let huellaDistribucion = $state('')

  let filtro = $state('')
  let editandoItem = $state<BorradorItem | null>(null)
  let confirmando = $state<{ tipo: 'menu' } | { tipo: 'item'; item: ItemMenuDto } | { tipo: 'descartar'; seguir: () => void } | null>(null)
  let sinPreguntar = false

  const porId = $derived(new Map(items.map((i) => [idDeIri(i.id), i])))
  const menusPorId = $derived(new Map(lista.map((m) => [idDeIri(m.id), m])))
  const abierto = $derived(menuId === null ? null : (menusPorId.get(menuId) ?? null))
  const sucioArbol = $derived(huellaArbol !== '' && huellaArbol !== JSON.stringify(toTree(filas)))
  const sucioDistribucion = $derived(huellaDistribucion !== '' && huellaDistribucion !== JSON.stringify(distribucion))
  const sucioBorrador = $derived(borrador !== null && (!borrador.id || JSON.stringify(borrador) !== huellaBorrador))
  const opcionesRoles = $derived(roles.map((r) => ({ id: idDeIri(r.id), nombre: r.nombre })))
  const paleta = $derived.by(() => {
    const usados = new Set(filas.map((f) => f.id))
    const q = filtro.trim().toLocaleLowerCase()
    return items.filter((i) => !usados.has(idDeIri(i.id)) && (!q || `${i.nombre} ${destinoDe(i)}`.toLocaleLowerCase().includes(q)))
  })

  function borradorDe(m: MenuDto | null) {
    borrador = m ? { id: m.id, nombre: m.nombre, roles: m.roles.map((r) => idDeIri(r.id)) } : null
    huellaBorrador = JSON.stringify(borrador)
  }
  function ponerArbol(f: OutlineRow[]) {
    filas = f
    huellaArbol = JSON.stringify(toTree(f))
  }
  function ponerDistribucion(d: DistribucionDto) {
    distribucion = { ...distribucionVacia(), ...d }
    huellaDistribucion = JSON.stringify(distribucion)
  }

  async function abrir(id: number | null) {
    menuId = id
    ponerArbol([])
    huellaArbol = ''
    borradorDe(id === null ? null : (menusPorId.get(id) ?? null))
    if (id === null) return
    cargandoArbol = true
    try {
      const arbol = await api.fetchArbol(id)
      if (menuId === id) ponerArbol(flatten(arbol))
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargandoArbol = false
    }
  }

  async function cargar() {
    cargando = true
    error = ''
    try {
      const [c, d] = await Promise.all([api.fetchCatalogoMenus(), api.fetchDistribucion()])
      lista = c.menus
      items = c.menuItems
      roles = c.roles
      rutas = c.vueRoutes
      ponerDistribucion(d)
      const primero = lista[0]
      if (menuId === null && primero) void abrir(idDeIri(primero.id))
    } catch (e) {
      error = textoDeError(e)
    } finally {
      cargando = false
    }
  }
  void cargar()

  /** El armazón toma los cambios sin recargar. */
  const refrescarArmazon = () => void menusDelUsuario.cargar()

  function siNoHayCambios(seguir: () => void) {
    if (sucioArbol) confirmando = { tipo: 'descartar', seguir }
    else seguir()
  }

  beforeNavigate((nav) => {
    if (sinPreguntar || !(sucioArbol || sucioDistribucion) || nav.type === 'leave' || !nav.to) return
    nav.cancel()
    const url = nav.to.url.pathname + nav.to.url.search
    confirmando = {
      tipo: 'descartar',
      seguir: async () => {
        sinPreguntar = true
        try {
          await goto(url)
        } finally {
          sinPreguntar = false
        }
      },
    }
  })

  async function ejecutar(accion: () => Promise<unknown>, exito: string): Promise<boolean> {
    guardando = true
    try {
      await accion()
      avisos.exito(exito)
      return true
    } catch (e) {
      avisos.error(textoDeError(e))
      return false
    } finally {
      guardando = false
    }
  }

  const guardarArbol = () =>
    ejecutar(async () => {
      if (menuId === null) return
      ponerArbol(flatten(await api.guardarArbol(menuId, toTree(filas))))
      refrescarArmazon()
    }, 'Árbol del menú guardado.')

  async function guardarBorrador(e: SubmitEvent) {
    e.preventDefault()
    const b = borrador
    if (!b || !b.nombre.trim()) return
    const iri = new Map(roles.map((r) => [idDeIri(r.id), r.id]))
    await ejecutar(async () => {
      const m = await api.guardarMenu({ id: b.id, nombre: b.nombre.trim(), roles: b.roles.map((r) => iri.get(r)!).filter(Boolean) })
      const i = lista.findIndex((x) => x.id === m.id)
      lista = i >= 0 ? lista.with(i, m) : [...lista, m]
      if (i >= 0) borradorDe(m)
      else await abrir(idDeIri(m.id))
      refrescarArmazon()
    }, b.id ? 'Menú guardado.' : 'Menú creado.')
  }

  async function eliminarMenu() {
    const m = abierto
    if (!m) return
    const ok = await ejecutar(async () => {
      await api.eliminarMenu(m.id)
      const id = idDeIri(m.id)
      lista = lista.filter((x) => x.id !== m.id)
      // Sus lugares en las áreas se borran en cascada.
      const pendiente = sucioDistribucion
      distribucion = sinMenu(distribucion, id)
      if (!pendiente) huellaDistribucion = JSON.stringify(distribucion)
      const primero = lista[0]
      await abrir(primero ? idDeIri(primero.id) : null)
      refrescarArmazon()
    }, 'Menú eliminado.')
    if (ok) confirmando = null
  }

  async function guardarItem(b: BorradorItem) {
    const icon = b.icon ? await api.asegurarIcono(b.icon) : null
    const g = await api.guardarItem({ ...b, icon })
    const i = items.findIndex((x) => x.id === g.id)
    items = i >= 0 ? items.with(i, g) : [...items, g]
    avisos.exito(b.id ? 'Ítem guardado.' : 'Ítem creado.')
    if (b.id) refrescarArmazon()
  }

  async function eliminarItem(item: ItemMenuDto) {
    const ok = await ejecutar(async () => {
      await api.eliminarItem(item.id)
      items = items.filter((x) => x.id !== item.id)
      const i = filas.findIndex((f) => f.id === idDeIri(item.id))
      if (i >= 0) {
        // Sus hijos suben un nivel, igual que en el servidor.
        const pendiente = sucioArbol
        filas = liftRow(filas, i)
        if (!pendiente) huellaArbol = JSON.stringify(toTree(filas))
      }
      refrescarArmazon()
    }, 'Ítem eliminado.')
    if (ok) confirmando = null
  }

  const agregar = (item: ItemMenuDto) => {
    const id = idDeIri(item.id)
    filas = [...filas, { key: rowKey(id), id, depth: 0 }]
  }
  const editar = (i: ItemMenuDto | null) =>
    (editandoItem = i ? { id: i.id, nombre: i.nombre, icon: i.icon?.icon ?? null, route: i.route?.id ?? null, path: i.path } : { nombre: '', icon: null, route: null, path: null })

  function moverEnArea(area: Area, desde: number, hasta: number) {
    const ids = [...distribucion[area]]
    if (hasta < 0 || hasta >= ids.length) return
    const [x] = ids.splice(desde, 1)
    ids.splice(hasta, 0, x!)
    distribucion[area] = ids
  }
  const guardarDistribucion = () =>
    ejecutar(async () => {
      ponerDistribucion(await api.guardarDistribucion(distribucion))
      refrescarArmazon()
    }, 'Distribución guardada.')

  const nombreMenu = (id: number) => menusPorId.get(id)?.nombre ?? `Menú ${id}`
  const rolesDe = (id: number) => (menusPorId.get(id)?.roles ?? []).map((r) => r.nombre).join(', ')
  const boton = 'grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-realce hover:text-tinta disabled:opacity-30 disabled:hover:bg-transparent'
</script>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    <Segmentado etiqueta="Qué editar" opciones={[{ id: 'menus', nombre: `Menús (${lista.length})` }, { id: 'areas', nombre: 'Dónde se muestran' }]} valor={pestana} onelegir={(p) => (pestana = p as 'menus' | 'areas')} />
    <span class="flex-1"></span>
    {#if pestana === 'menus'}
      {#if sucioArbol}<span class="text-sm text-ambar">Árbol sin guardar</span>{/if}
      <Boton variante="principal" icono="save-outline" ocupado={guardando && sucioArbol} disabled={!sucioArbol || guardando} onclick={guardarArbol}>Guardar árbol</Boton>
    {:else}
      {#if sucioDistribucion}<span class="text-sm text-ambar">Distribución sin guardar</span>{/if}
      <Boton variante="principal" icono="save-outline" ocupado={guardando && sucioDistribucion} disabled={!sucioDistribucion || guardando} onclick={guardarDistribucion}>Guardar distribución</Boton>
    {/if}
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if cargando}
    <div class="h-96 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if pestana === 'menus'}
    <div class="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_18rem] @6xl:grid-cols-[14rem_minmax(0,1fr)_19rem]">
      <aside class="flex flex-col gap-2 @4xl:col-span-2 @6xl:col-span-1" aria-label="Menús">
        <ul class="flex max-h-60 flex-col divide-y divide-linea overflow-y-auto rounded-lg border border-linea bg-papel @6xl:max-h-[calc(100dvh-12rem)]">
          {#each lista as m (m.id)}
            {@const id = idDeIri(m.id)}
            <li class="relative">
              {#if id === menuId}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
              <button type="button" class="w-full px-4 py-2.5 text-left text-sm hover:bg-realce {id === menuId ? 'bg-realce font-medium' : ''}" aria-current={id === menuId ? 'true' : undefined} onclick={() => id !== menuId && siNoHayCambios(() => void abrir(id))}>{m.nombre}</button>
            </li>
          {:else}
            <li class="p-4 text-center text-sm text-tinta-2">Todavía no hay menús.</li>
          {/each}
        </ul>
        <Boton variante="quieto" icono="add" onclick={() => siNoHayCambios(() => (void abrir(null), (borrador = { nombre: '', roles: [] })))}>Nuevo menú</Boton>
      </aside>

      <section class="flex min-w-0 flex-col gap-4" aria-label="Menú abierto">
        {#if borrador}
          <form class="grid items-end gap-3 rounded-lg border border-linea bg-papel p-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]" onsubmit={guardarBorrador}>
            <Campo etiqueta="Nombre" para="menu-nombre">
              <input id="menu-nombre" class={control} required maxlength="255" bind:value={borrador.nombre} />
            </Campo>
            <Campo etiqueta="Mostrar solo a" para="menu-roles" ayuda="Sin roles se muestra a todos; cada uno ve los ítems que puede abrir.">
              <ElegirVarios id="menu-roles" opciones={opcionesRoles} valor={borrador.roles} oncambio={(v) => borrador && (borrador.roles = v)} placeholder="Todos los roles" />
            </Campo>
            <div class="flex gap-1">
              <Boton type="submit" ocupado={guardando && sucioBorrador} disabled={!borrador.nombre.trim() || !sucioBorrador}>{borrador.id ? 'Guardar' : 'Crear'}</Boton>
              {#if borrador.id}<Boton variante="quieto" icono="delete-outline" class="text-rojo" aria-label="Eliminar el menú" title="Eliminar el menú" onclick={() => (confirmando = { tipo: 'menu' })} />{/if}
            </div>
          </form>
        {/if}

        {#if cargandoArbol}
          <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
        {:else if menuId !== null}
          <p class="text-sm text-tinta-2">Arrastra arriba y abajo para ordenar y a los lados para cambiar de nivel, o usa las flechas. La × quita el ítem del menú y sus hijos suben un nivel.</p>
          <Esquema {filas} oncambio={(f) => (filas = f)} quitable etiquetaQuitar="Quitar del menú" nombre={(id) => porId.get(id)?.nombre ?? 'el ítem'} vacio="Agrega ítems desde la lista de la derecha.">
            {#snippet fila({ id })}
              {@const i = porId.get(id)}
              <Icono nombre={i?.icon?.icon ?? 'fiber-manual-record'} tam={18} class="shrink-0 text-tinta-2" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{i?.nombre ?? `Ítem ${id}`}</span>
                <span class="block truncate text-xs text-tinta-3">{destinoDe(i)}</span>
              </span>
            {/snippet}
          </Esquema>
        {:else if !borrador}
          <p class="rounded-lg border border-dashed border-linea-2 p-10 text-center text-sm text-tinta-2">Elige un menú o crea uno.</p>
        {/if}
      </section>

      <aside class="flex flex-col gap-3" aria-labelledby="t-items">
        <div class="flex items-center gap-2">
          <h2 id="t-items" class="flex-1 font-semibold">Ítems</h2>
          <Boton tam="sm" icono="add" onclick={() => editar(null)}>Nuevo ítem</Boton>
        </div>
        <label class="relative">
          <span class="sr-only">Filtrar ítems</span>
          <Icono nombre="search" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
          <input type="search" class="{control} pl-9" placeholder="Filtrar ítems" bind:value={filtro} />
        </label>
        <ul class="flex max-h-[calc(100dvh-16rem)] flex-col divide-y divide-linea overflow-y-auto rounded-lg border border-linea bg-papel">
          {#each paleta as i (i.id)}
            <li class="flex items-center gap-2 py-2 pr-2 pl-3">
              <Icono nombre={i.icon?.icon ?? 'fiber-manual-record'} tam={18} class="shrink-0 text-tinta-2" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{i.nombre}</span>
                <span class="block truncate text-xs text-tinta-3">{destinoDe(i)}</span>
              </span>
              {#if menuId !== null}<button type="button" class={boton} aria-label="Agregar {i.nombre} al menú" title="Agregar al menú" onclick={() => agregar(i)}><Icono nombre="add" tam={18} /></button>{/if}
              <button type="button" class={boton} aria-label="Editar {i.nombre}" title="Editar" onclick={() => editar(i)}><Icono nombre="edit-outline" tam={18} /></button>
              <button type="button" class="{boton} hover:text-rojo" aria-label="Eliminar {i.nombre}" title="Eliminar" onclick={() => (confirmando = { tipo: 'item', item: i })}><Icono nombre="delete-outline" tam={18} /></button>
            </li>
          {:else}
            <li class="p-4 text-center text-sm text-tinta-2">{filtro ? 'Ningún ítem coincide.' : 'Todos los ítems están en el menú.'}</li>
          {/each}
        </ul>
      </aside>
    </div>
  {:else}
    <p class="text-sm text-tinta-2">Qué menús se despliegan en cada parte de la pantalla y en qué orden. Cada menú solo se muestra a los roles que tenga.</p>
    <div class="grid items-start gap-5 @4xl:grid-cols-3">
      {#each AREAS_MENU as a (a.area)}
        {@const ids = distribucion[a.area]}
        {@const libres = lista.filter((m) => !ids.includes(idDeIri(m.id)))}
        <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-4" aria-labelledby="area-{a.area}">
          <div>
            <h2 id="area-{a.area}" class="font-semibold">{a.nombre}</h2>
            <p class="text-xs text-tinta-3">{a.ayuda}</p>
          </div>
          {#if ids.length}
            <ol class="flex flex-col divide-y divide-linea rounded-md border border-linea">
              {#each ids as id, n (id)}
                <li class="flex items-center gap-2 py-2 pr-1 pl-3">
                  <span class="w-5 text-xs text-tinta-3 tabular-nums">{n + 1}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium">{nombreMenu(id)}</span>
                    <span class="block truncate text-xs text-tinta-3">{rolesDe(id) || 'Para todos los roles'}</span>
                  </span>
                  <button type="button" class={boton} aria-label="Subir {nombreMenu(id)}" disabled={n === 0} onclick={() => moverEnArea(a.area, n, n - 1)}><Icono nombre="arrow-upward" tam={18} /></button>
                  <button type="button" class={boton} aria-label="Bajar {nombreMenu(id)}" disabled={n === ids.length - 1} onclick={() => moverEnArea(a.area, n, n + 1)}><Icono nombre="arrow-downward" tam={18} /></button>
                  <button type="button" class="{boton} hover:text-rojo" aria-label="Quitar {nombreMenu(id)} de {a.nombre}" onclick={() => (distribucion[a.area] = ids.filter((x) => x !== id))}><Icono nombre="close" tam={18} /></button>
                </li>
              {/each}
            </ol>
          {:else}
            <p class="rounded-md border border-dashed border-linea-2 p-4 text-center text-sm text-tinta-2">Ningún menú aquí.</p>
          {/if}
          <label class="sr-only" for="agregar-{a.area}">Agregar un menú a {a.nombre}</label>
          <select id="agregar-{a.area}" class={seleccion} disabled={!libres.length} value="" onchange={(e) => {
            const v = Number(e.currentTarget.value)
            if (v) distribucion[a.area] = [...ids, v]
            e.currentTarget.value = ''
          }}>
            <option value="">{libres.length ? 'Agregar un menú…' : 'Ya están todos'}</option>
            {#each libres as m (m.id)}<option value={idDeIri(m.id)}>{m.nombre}</option>{/each}
          </select>
        </section>
      {/each}
    </div>
  {/if}
</div>

{#if editandoItem}
  <ItemDialogo inicial={editandoItem} {rutas} onguardar={guardarItem} oncerrar={() => (editandoItem = null)} />
{/if}

{#if confirmando?.tipo === 'menu' && abierto}
  <Confirmar titulo="¿Eliminar «{abierto.nombre}»?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={eliminarMenu} oncerrar={() => (confirmando = null)}>
    También se quita de todas las partes de la pantalla.
  </Confirmar>
{:else if confirmando?.tipo === 'item'}
  {@const item = confirmando.item}
  <Confirmar titulo="¿Eliminar «{item.nombre}»?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={() => eliminarItem(item)} oncerrar={() => (confirmando = null)}>
    Sale de todos los menús que lo usan, y sus hijos suben un nivel.
  </Confirmar>
{:else if confirmando?.tipo === 'descartar'}
  {@const seguir = confirmando.seguir}
  <Confirmar titulo="¿Descartar los cambios?" accion="Descartar" variante="peligro" onaceptar={() => ((confirmando = null), seguir())} oncerrar={() => (confirmando = null)}>
    Se pierden los cambios sin guardar de esta pantalla.
  </Confirmar>
{/if}
