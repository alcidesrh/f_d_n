<script lang="ts">
  /**
   * Roles: cada rol es un puesto con las capacidades del catálogo que concede
   * (por área; las de listados y formularios en una fila por entidad) y sus
   * límites. No hereda de otro rol; dónde rige lo decide cada asignación.
   * Ver pide `iam.ver`; crear, editar y eliminar, `iam.roles`. El backend no
   * deja conceder lo que quien edita no tiene. El rol de sistema no se edita.
   */
  import { tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import * as api from '#lib/acceso/api.ts'
  import { agruparCatalogo, cambiosDeCapacidades, type GrupoCapacidades } from '#lib/dominio/acceso/reglas.ts'
  import type { AsignacionDeRol, CatalogoAcceso, DefinicionCapacidad, OpcionLugar, Rol, RolPayload } from '#lib/dominio/acceso/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const OPERACIONES = ['ver', 'editar', 'eliminar'] as const
  const NOMBRE_OPERACION = { ver: 'Ver', editar: 'Editar', eliminar: 'Eliminar' } as const

  let catalogo = $state.raw<CatalogoAcceso | null>(null)
  let roles = $state.raw<Rol[]>([])
  let cargando = $state(true)
  let guardando = $state(false)
  let error = $state('')
  let busqueda = $state('')
  let seleccion = $state.raw<Rol | null>(null)
  let pestana = $state<'capacidades' | 'usuarios'>('capacidades')
  let usuariosRol = $state.raw<AsignacionDeRol[] | null>(null)
  let cargandoUsuarios = $state(false)
  let borrador = $state<{ nombre: string; descripcion: string; limites: Record<string, number | null> } | null>(null)
  let marcadas = $state<Record<string, boolean>>({})
  let confirmando = $state<'guardar' | 'eliminar' | null>(null)
  let editor = $state<HTMLElement | null>(null)

  const puedeEditar = $derived(catalogo?.puede.roles ?? false)
  const actual = $derived(borrador ? seleccion : null)
  const soloLectura = $derived(!puedeEditar || Boolean(actual?.sistema))
  const grupos = $derived(agruparCatalogo(catalogo?.capacidades ?? []))
  const nombres = $derived(new Map((catalogo?.capacidades ?? []).map((c) => [c.codigo, c.nombre])))
  const elegidas = $derived(
    Object.entries(marcadas)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .sort(),
  )
  const diferencia = $derived(actual ? cambiosDeCapacidades(actual.capacidades, elegidas) : { agregadas: [], quitadas: [] })
  const accesos = enlace('accesos')

  const rolesVisibles = $derived.by(() => {
    const q = busqueda.trim().toLocaleLowerCase()
    if (!q) return roles
    return roles.filter((r) => `${r.nombre} ${r.descripcion ?? ''} ${r.capacidades.map((c) => `${c} ${nombres.get(c) ?? ''}`).join(' ')}`.toLocaleLowerCase().includes(q))
  })

  function limpios(l: Record<string, number | null | undefined>): Record<string, number> {
    return Object.fromEntries(
      Object.entries(l)
        .filter(([, v]) => v !== null && v !== undefined && !Number.isNaN(v))
        .sort(([a], [b]) => a.localeCompare(b)),
    ) as Record<string, number>
  }

  const cambios = $derived.by(() => {
    if (!borrador) return ''
    if (!actual) return borrador.nombre.trim() ? 'Rol nuevo sin guardar' : ''
    const { agregadas, quitadas } = diferencia
    const datos = borrador.nombre !== actual.nombre || borrador.descripcion !== (actual.descripcion ?? '')
    const limites = JSON.stringify(limpios(borrador.limites)) !== JSON.stringify(limpios(actual.limites))
    const partes = [agregadas.length ? `${agregadas.length} más` : '', quitadas.length ? `${quitadas.length} menos` : '', datos ? 'nombre o descripción' : '', limites ? 'límites' : ''].filter(Boolean)
    return partes.length ? `Sin guardar: ${partes.join(', ')}` : ''
  })

  async function cargar() {
    cargando = true
    error = ''
    try {
      ;[catalogo, roles] = await Promise.all([api.fetchCatalogo(), api.fetchRoles()])
      if (seleccion) {
        const otra = roles.find((r) => r.id === seleccion!.id)
        if (otra) elegir(otra)
        else {
          seleccion = null
          borrador = null
        }
      }
    } catch (e) {
      error = textoDeError(e)
    } finally {
      cargando = false
    }
  }
  void cargar()

  async function mostrarEditor() {
    await tick()
    if (editor && editor.getBoundingClientRect().top > window.innerHeight / 2) editor.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function elegir(r: Rol) {
    if (seleccion?.id !== r.id) {
      pestana = 'capacidades'
      usuariosRol = null
    }
    seleccion = r
    borrador = { nombre: r.nombre, descripcion: r.descripcion ?? '', limites: { ...r.limites } }
    marcadas = Object.fromEntries(r.capacidades.map((c) => [c, true]))
    void mostrarEditor()
  }

  function nuevo() {
    seleccion = null
    pestana = 'capacidades'
    usuariosRol = null
    borrador = { nombre: '', descripcion: '', limites: {} }
    marcadas = {}
    void mostrarEditor()
  }

  const limitesDe = (c: DefinicionCapacidad) => (catalogo?.limites ?? []).filter((l) => l.capacidad === c.codigo)
  const codigosDe = (g: GrupoCapacidades) => [...g.dominio.map((c) => c.codigo), ...g.recursos.flatMap((r) => OPERACIONES.map((op) => r[op]?.codigo).filter((c): c is string => Boolean(c)))]
  /** true: todas; false: ninguna; null: algunas. */
  function estadoArea(g: GrupoCapacidades): boolean | null {
    const codigos = codigosDe(g)
    const n = codigos.filter((c) => marcadas[c]).length
    return n === 0 ? false : n === codigos.length ? true : null
  }
  function marcarArea(g: GrupoCapacidades, valor: boolean) {
    const m = { ...marcadas }
    for (const c of codigosDe(g)) m[c] = valor
    marcadas = m
  }
  const cuantasDe = (g: GrupoCapacidades) => {
    const codigos = codigosDe(g)
    return `${codigos.filter((c) => marcadas[c]).length} de ${codigos.length}`
  }

  function descartar() {
    if (actual) elegir(actual)
    else borrador = null
  }

  async function verUsuarios() {
    pestana = 'usuarios'
    const id = seleccion?.id
    if (id === undefined || usuariosRol) return
    cargandoUsuarios = true
    try {
      const filas = await api.fetchUsuariosRol(id)
      if (seleccion?.id === id) usuariosRol = filas
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargandoUsuarios = false
    }
  }

  function alcance(a: AsignacionDeRol): string {
    if (a.agencia) return `Agencia ${a.agencia}`
    const lista = (items: OpcionLugar[] | null, todos: string) => (items === null ? todos : items.length ? items.map((i) => i.nombre).join(', ') : 'ninguna')
    return `Empresas: ${lista(a.empresas, 'todas')}. Estaciones: ${lista(a.estaciones, 'todas')}.`
  }

  function vigencia(a: AsignacionDeRol): string {
    const fecha = (iso: string) => iso.split('-').reverse().join('/')
    if (a.desde && a.hasta) return `Del ${fecha(a.desde)} al ${fecha(a.hasta)}`
    if (a.desde) return `Desde el ${fecha(a.desde)}`
    if (a.hasta) return `Hasta el ${fecha(a.hasta)}`
    return 'Siempre'
  }

  function payload(): RolPayload {
    const b = borrador!
    const capacidades = elegidas
    // Un límite solo vale con su capacidad marcada.
    const limites = Object.fromEntries(Object.entries(limpios(b.limites)).filter(([codigo]) => capacidades.includes((catalogo?.limites ?? []).find((l) => l.codigo === codigo)?.capacidad ?? '')))
    return { nombre: b.nombre.trim(), descripcion: b.descripcion.trim() || null, capacidades, limites }
  }

  function pedirGuardar() {
    if (!borrador?.nombre.trim()) {
      avisos.aviso('El rol necesita un nombre.')
      return
    }
    if (actual && actual.usuarios > 0 && (diferencia.agregadas.length || diferencia.quitadas.length)) confirmando = 'guardar'
    else void guardar()
  }

  async function guardar() {
    const r = actual
    guardando = true
    try {
      const guardado = r ? await api.guardarRol(r.id, payload()) : await api.crearRol(payload())
      avisos.exito(r ? 'Rol guardado.' : 'Rol creado.')
      confirmando = null
      await cargar()
      const otro = roles.find((x) => x.id === guardado.id)
      if (otro) elegir(otro)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      guardando = false
    }
  }

  async function eliminar() {
    const r = actual
    if (!r) return
    guardando = true
    try {
      await api.eliminarRol(r.id)
      avisos.exito('Rol eliminado.')
      confirmando = null
      seleccion = null
      borrador = null
      await cargar()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      guardando = false
    }
  }

  const casilla = 'size-4 accent-jade disabled:opacity-50'
  const nombresDe = (codigos: string[]) => codigos.map((c) => nombres.get(c) ?? c).join(', ')
</script>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    <label class="relative min-w-48 flex-1 @5xl:max-w-72">
      <span class="sr-only">Buscar rol o capacidad</span>
      <Icono nombre="search" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
      <input type="search" class="{control} pl-9" placeholder="Buscar rol o capacidad" bind:value={busqueda} />
    </label>
    <span class="flex-1"></span>
    {#if accesos}<a href={accesos} class="text-sm text-jade underline-offset-2 hover:underline">¿Quién puede…?</a>{/if}
    {#if puedeEditar}<Boton icono="add" onclick={nuevo}>Nuevo rol</Boton>{/if}
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="grid items-start gap-5 @5xl:grid-cols-[18rem_minmax(0,1fr)]">
    <aside class="@5xl:sticky @5xl:top-20">
      {#if cargando && !roles.length}
        <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
      {:else}
        <ul class="flex max-h-[40dvh] flex-col divide-y divide-linea overflow-y-auto rounded-lg border border-linea bg-papel @5xl:max-h-[calc(100dvh-10rem)]" aria-label="Roles">
          {#each rolesVisibles as r (r.id)}
            {@const activo = r.id === seleccion?.id}
            <li class="relative">
              {#if activo}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
              <button type="button" class="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-realce {activo ? 'bg-realce' : ''}" aria-current={activo ? 'true' : undefined} onclick={() => elegir(r)}>
                <Icono nombre={r.sistema ? 'shield-lock-outline' : 'badge-outline'} tam={18} class="mt-0.5 text-tinta-3" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium">{r.nombre}</span>
                  {#if r.descripcion}<span class="block text-xs leading-snug text-tinta-3">{r.descripcion}</span>{/if}
                </span>
                <span class="text-xs text-tinta-3 tabular-nums" title="{r.usuarios} con asignación vigente">{r.usuarios}<span class="sr-only"> con asignación vigente</span></span>
              </button>
            </li>
          {:else}
            <li class="p-6 text-center text-sm text-tinta-2">Ningún rol coincide.</li>
          {/each}
        </ul>
      {/if}
    </aside>

    <section bind:this={editor} class="flex min-w-0 flex-col gap-5" aria-label="Rol">
      {#if !borrador}
        <p class="hidden rounded-lg border border-dashed border-linea-2 p-10 text-center text-sm text-tinta-2 @5xl:block">Elige un rol para ver qué concede{puedeEditar ? ', o crea uno' : ''}.</p>
      {:else}
        <div class="grid gap-4 @3xl:grid-cols-2">
          <Campo etiqueta="Nombre" para="rol-nombre">
            <input id="rol-nombre" class={control} bind:value={borrador.nombre} disabled={soloLectura} placeholder="ROLE_VENDEDOR o Vendedor de taquilla" />
          </Campo>
          <Campo etiqueta="Descripción" para="rol-descripcion">
            <input id="rol-descripcion" class={control} bind:value={borrador.descripcion} disabled={soloLectura} placeholder="Qué hace quien tiene este rol" />
          </Campo>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {#if actual}
            <Segmentado etiqueta="Vista del rol" opciones={[{ id: 'capacidades', nombre: 'Capacidades' }, { id: 'usuarios', nombre: actual.usuarios ? `Usuarios (${actual.usuarios})` : 'Usuarios' }]} valor={pestana} onelegir={(p) => (p === 'usuarios' ? verUsuarios() : (pestana = 'capacidades'))} />
          {/if}
          <span class="flex-1"></span>
          {#if actual?.sistema}<Pastilla etiqueta="Sistema: todo" severidad="contrast" />{:else}<Pastilla etiqueta="{elegidas.length} capacidades" severidad="info" />{/if}
        </div>

        {#if pestana === 'capacidades'}
          {#if actual?.sistema}
            <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">El rol de sistema tiene todas las capacidades, también las que se agreguen después, y no se edita. Dalo con cuidado: quien lo tiene puede todo.</p>
          {:else}
            {#each grupos as g (g.area)}
              {@const estado = estadoArea(g)}
              <fieldset class="overflow-hidden rounded-lg border border-linea bg-papel">
                <legend class="sr-only">{g.area}</legend>
                <div class="flex items-center gap-3 border-b border-linea bg-anden px-4 py-2.5">
                  <input type="checkbox" id="area-{g.area}" class={casilla} checked={estado === true} indeterminate={estado === null} disabled={soloLectura} onchange={(e) => marcarArea(g, e.currentTarget.checked)} />
                  <label for="area-{g.area}" class="flex-1 font-semibold">{g.area}</label>
                  <span class="text-xs text-tinta-3 tabular-nums">{cuantasDe(g)}</span>
                </div>
                {#if g.dominio.length}
                  <ul class="divide-y divide-linea">
                    {#each g.dominio as c (c.codigo)}
                      <li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
                        <input type="checkbox" id={c.codigo} class={casilla} checked={!!marcadas[c.codigo]} disabled={soloLectura} onchange={(e) => (marcadas = { ...marcadas, [c.codigo]: e.currentTarget.checked })} />
                        <label for={c.codigo} class="min-w-0 flex-1">
                          <span class="block text-sm">{c.nombre}</span>
                          <span class="flex flex-wrap gap-x-2 text-xs text-tinta-3"><code>{c.codigo}</code>{#each c.dimensiones as d (d)}<span>por {d === 'empresa' ? 'empresa' : 'estación'}</span>{/each}</span>
                        </label>
                        {#each limitesDe(c) as l (l.codigo)}
                          <span class="flex items-center gap-2">
                            <label for="l-{l.codigo}" class="text-xs text-tinta-3">{l.nombre}</label>
                            <input
                              id="l-{l.codigo}"
                              type="number"
                              class="{control} w-28 tabular-nums"
                              min="0"
                              max="100000"
                              placeholder="Sin límite"
                              disabled={soloLectura || !marcadas[c.codigo]}
                              value={borrador.limites[l.codigo] ?? ''}
                              oninput={(e) => borrador && (borrador.limites[l.codigo] = e.currentTarget.value === '' ? null : e.currentTarget.valueAsNumber)} />
                          </span>
                        {/each}
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if g.recursos.length}
                  <table class="w-full text-sm {g.dominio.length ? 'border-t border-linea' : ''}">
                    <caption class="sr-only">Datos de {g.area}</caption>
                    <thead class="text-left text-xs text-tinta-3">
                      <tr><th class="px-4 py-2 font-medium">Datos (listados y formularios)</th>{#each OPERACIONES as op (op)}<th class="w-20 px-2 py-2 text-center font-medium">{NOMBRE_OPERACION[op]}</th>{/each}</tr>
                    </thead>
                    <tbody class="divide-y divide-linea">
                      {#each g.recursos as r (r.recurso)}
                        <tr>
                          <td class="truncate px-4 py-2">{r.nombre}</td>
                          {#each OPERACIONES as op (op)}
                            {@const cap = r[op]}
                            <td class="px-2 py-2 text-center">
                              {#if cap}
                                <input type="checkbox" class={casilla} title={cap.codigo} aria-label="{r.nombre}: {NOMBRE_OPERACION[op].toLowerCase()}" checked={!!marcadas[cap.codigo]} disabled={soloLectura} onchange={(e) => (marcadas = { ...marcadas, [cap.codigo]: e.currentTarget.checked })} />
                              {:else}
                                <span class="text-xs text-tinta-3" title={op === 'ver' ? 'La ve cualquiera con sesión' : 'No se cambia desde el listado'}>{op === 'ver' ? 'libre' : 'no aplica'}</span>
                              {/if}
                            </td>
                          {/each}
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                {/if}
              </fieldset>
            {/each}
          {/if}
        {:else if cargandoUsuarios}
          <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
        {:else if usuariosRol && !usuariosRol.length}
          <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Ningún usuario tiene este rol.</p>
        {:else if usuariosRol}
          <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
            {#each usuariosRol as a (a.id)}
              {@const href = enlace('acceso-usuario', { id: a.usuario.id })}
              <li class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div class="min-w-0 flex-1">
                  <span class="block text-sm font-medium">{a.usuario.username}{#if !a.usuario.activo}<span class="ml-2 text-xs font-normal text-tinta-3">inactivo</span>{/if}</span>
                  <span class="block text-xs text-tinta-3">{a.usuario.nombre}. {alcance(a)}</span>
                </div>
                <Pastilla etiqueta={a.vigente ? vigencia(a) : `Fuera de vigencia: ${vigencia(a).toLowerCase()}`} severidad={a.vigente ? 'success' : 'secondary'} />
                {#if href}<Boton tam="sm" disabled={!a.puedeEditar} title={a.puedeEditar ? 'Abre sus accesos: rol, alcance y vigencia' : 'No puedes cambiar esta asignación'} onclick={() => goto(href)}>Editar</Boton>{/if}
              </li>
            {/each}
          </ul>
        {/if}

        {#if !soloLectura}
          <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] flex flex-wrap items-center justify-end gap-2 rounded-lg border border-linea bg-papel/95 p-3 backdrop-blur lg:bottom-3">
            {#if cambios}<span class="mr-auto text-sm text-ambar">{cambios}</span>{/if}
            {#if actual && !actual.sistema}<Boton variante="quieto" class="text-rojo" disabled={guardando} onclick={() => (confirmando = 'eliminar')}>Eliminar</Boton>{/if}
            <Boton variante="quieto" disabled={!cambios || guardando} onclick={descartar}>Descartar</Boton>
            <Boton variante="principal" ocupado={guardando && !confirmando} disabled={!cambios && !!actual} onclick={pedirGuardar}>{actual ? 'Guardar rol' : 'Crear rol'}</Boton>
          </div>
        {/if}
      {/if}
    </section>
  </div>
</div>

{#if confirmando === 'guardar' && actual}
  <Confirmar titulo="¿Cambiar un rol asignado?" accion="Guardar" ocupado={guardando} onaceptar={guardar} oncerrar={() => (confirmando = null)}>
    <p>Lo {actual.usuarios === 1 ? 'tiene 1 usuario' : `tienen ${actual.usuarios} usuarios`}: el cambio les rige desde ya.</p>
    {#if diferencia.agregadas.length}<p class="mt-2"><span class="font-medium">Ganan:</span> {nombresDe(diferencia.agregadas)}.</p>{/if}
    {#if diferencia.quitadas.length}<p class="mt-2"><span class="font-medium">Pierden:</span> {nombresDe(diferencia.quitadas)}.</p>{/if}
  </Confirmar>
{/if}
{#if confirmando === 'eliminar' && actual}
  <Confirmar titulo="¿Eliminar «{actual.descripcion || actual.nombre}»?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={eliminar} oncerrar={() => (confirmando = null)}>
    Solo se puede si nadie lo tiene asignado.
  </Confirmar>
{/if}
