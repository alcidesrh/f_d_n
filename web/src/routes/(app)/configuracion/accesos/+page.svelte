<script lang="ts">
  /**
   * Accesos: los usuarios de un rol, con modificar y revocar cada asignación
   * (con `iam.asignar`, sin escalar privilegios: lo dice `puedeEditar`);
   * «¿Quién puede…?», una capacidad y, si se quiere, una empresa y una
   * estación: quién la tiene y por qué asignación; y los usuarios activos que
   * no pueden hacer nada, para revisarlos. Con `iam.ver`.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import * as api from '#lib/acceso/api.ts'
  import AsignacionDialogo from '#lib/acceso/AsignacionDialogo.svelte'
  import { describirAmbito } from '#lib/dominio/acceso/reglas.ts'
  import type { AsignacionDeRol, CatalogoAcceso, FilaQuienPuede, FilaSinAlcance, OpcionLugar, Rol } from '#lib/dominio/acceso/tipos.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'

  const PASO = 50
  type Pestana = 'rol' | 'quien' | 'sin'
  let pestana = $state<Pestana>('rol')
  let catalogo = $state.raw<CatalogoAcceso | null>(null)
  let roles = $state.raw<Rol[]>([])
  let error = $state('')

  // Por rol
  let rolId = $state<number | null>(null)
  let delRol = $state.raw<AsignacionDeRol[] | null>(null)
  let rolConsultado = $state<number | null>(null)
  let buscandoRol = $state(false)
  let verRol = $state(PASO)
  let editando = $state.raw<AsignacionDeRol | null>(null)
  let revocando = $state.raw<AsignacionDeRol | null>(null)
  let ocupado = $state(false)

  // ¿Quién puede?
  let capacidad = $state('')
  let empresa = $state<number | null>(null)
  let estacion = $state<number | null>(null)
  let quienes = $state.raw<FilaQuienPuede[] | null>(null)
  let buscando = $state(false)
  let verQuien = $state(PASO)

  // Sin alcance
  let sinAlcance = $state.raw<FilaSinAlcance[] | null>(null)
  let cargandoSin = $state(false)

  const roles_ = enlace('acceso-roles')
  const nombres = $derived({
    empresas: new Map((catalogo?.empresas ?? []).map((e) => [e.id, e.nombre])),
    estaciones: new Map((catalogo?.estaciones ?? []).map((e) => [e.id, e.nombre])),
  })
  const porArea = $derived.by(() => {
    const grupos = new Map<string, { codigo: string; nombre: string }[]>()
    for (const c of catalogo?.capacidades ?? []) {
      const g = grupos.get(c.area)
      if (g) g.push(c)
      else grupos.set(c.area, [c])
    }
    return [...grupos]
  })
  const rolesOrdenados = $derived([...roles].sort((a, b) => (a.descripcion || a.nombre).localeCompare(b.descripcion || b.nombre)))
  const usuarioDe = (id: number) => enlace('acceso-usuario', { id })

  void Promise.all([api.fetchCatalogo(), api.fetchRoles()]).then(
    ([c, r]) => ((catalogo = c), (roles = r)),
    (e) => (error = textoDeError(e)),
  )

  async function cargarSinAlcance() {
    cargandoSin = true
    try {
      sinAlcance = await api.fetchSinAlcance()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargandoSin = false
    }
  }
  void cargarSinAlcance()

  function cambiarPestana(p: Pestana) {
    pestana = p
    if (p === 'sin') void cargarSinAlcance()
  }

  async function consultarRol(id: number) {
    buscandoRol = true
    try {
      delRol = await api.fetchUsuariosRol(id)
      rolConsultado = id
      verRol = PASO
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      buscandoRol = false
    }
  }
  function buscarRol(e: SubmitEvent) {
    e.preventDefault()
    if (rolId !== null) void consultarRol(rolId)
  }
  // Tras modificar o revocar: la fila puede cambiar o dejar de ser de este rol.
  const recargarRol = () => rolConsultado !== null && void consultarRol(rolConsultado)

  async function revocar() {
    const a = revocando
    if (!a) return
    ocupado = true
    try {
      await api.revocar(a.id)
      avisos.exito('Rol revocado.')
      revocando = null
      recargarRol()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }

  async function buscar(e: SubmitEvent) {
    e.preventDefault()
    if (!capacidad) return
    buscando = true
    try {
      quienes = await api.fetchQuienPuede(capacidad, empresa, estacion)
      verQuien = PASO
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      buscando = false
    }
  }

  function alcance(a: AsignacionDeRol): string {
    if (a.agencia) return `Agencia ${a.agencia}`
    const lista = (items: OpcionLugar[] | null, todas: string) => (items === null ? todas : items.map((i) => i.nombre).join(', ') || 'ninguna')
    return `Empresas: ${lista(a.empresas, 'todas')}. Estaciones: ${lista(a.estaciones, 'todas')}.`
  }
  function vigencia(a: AsignacionDeRol): string {
    if (a.desde && a.hasta) return `Del ${fechaCorta(a.desde)} al ${fechaCorta(a.hasta)}`
    if (a.desde) return `Desde el ${fechaCorta(a.desde)}`
    if (a.hasta) return `Hasta el ${fechaCorta(a.hasta)}`
    return 'Sin vencimiento'
  }
  const filaUsuario = 'flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3'
</script>

{#snippet usuario(u: { id: number; username: string; nombre: string })}
  {@const href = usuarioDe(u.id)}
  <div class="min-w-0 flex-1">
    {#if href}<a {href} class="text-sm font-medium text-jade underline-offset-2 hover:underline">{u.username}</a>{:else}<span class="text-sm font-medium">{u.username}</span>{/if}
    <span class="block truncate text-xs text-tinta-3">{u.nombre}</span>
  </div>
{/snippet}

{#snippet mas(total: number, visibles: number, ver: () => void)}
  {#if total > visibles}
    <div class="flex justify-center"><Boton variante="quieto" onclick={ver}>Mostrar {Math.min(PASO, total - visibles)} más de {total - visibles}</Boton></div>
  {/if}
{/snippet}

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    <Segmentado
      etiqueta="Consulta"
      opciones={[
        { id: 'rol', nombre: 'Por rol' },
        { id: 'quien', nombre: '¿Quién puede?' },
        { id: 'sin', nombre: sinAlcance?.length ? `Sin alcance (${sinAlcance.length})` : 'Sin alcance' },
      ]}
      valor={pestana}
      onelegir={(p) => cambiarPestana(p as Pestana)} />
    <span class="flex-1"></span>
    {#if roles_}<a href={roles_} class="text-sm text-jade underline-offset-2 hover:underline">Roles y capacidades</a>{/if}
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if pestana === 'rol'}
    <form class="grid items-end gap-3 @2xl:grid-cols-[minmax(0,1fr)_auto]" onsubmit={buscarRol}>
      <Campo etiqueta="Rol" para="acc-rol">
        <select id="acc-rol" class={seleccion} bind:value={rolId}>
          <option value={null} disabled>Elige el rol</option>
          {#each rolesOrdenados as r (r.id)}<option value={r.id}>{r.descripcion || r.nombre} ({r.usuarios})</option>{/each}
        </select>
      </Campo>
      <Boton variante="principal" type="submit" ocupado={buscandoRol} disabled={rolId === null}>Ver usuarios</Boton>
    </form>

    {#if delRol && !delRol.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Ningún usuario tiene este rol.</p>
    {:else if delRol}
      <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
        {#each delRol.slice(0, verRol) as a (a.id)}
          <li class={filaUsuario}>
            {@render usuario(a.usuario)}
            <p class="min-w-0 basis-full text-sm text-tinta-2 @3xl:basis-auto @3xl:flex-1">{alcance(a)}</p>
            <Pastilla etiqueta={a.vigente ? vigencia(a) : `Fuera de vigencia: ${vigencia(a).toLowerCase()}`} severidad={a.vigente ? 'success' : 'secondary'} />
            {#if a.puedeEditar && catalogo}
              <div class="flex gap-1">
                <Boton variante="quieto" tam="sm" icono="edit-outline" aria-label="Modificar la asignación de {a.usuario.username}" title="Modificar" onclick={() => (editando = a)} />
                <Boton variante="quieto" tam="sm" icono="remove-moderator-outline" class="text-rojo" aria-label="Revocar la asignación de {a.usuario.username}" title="Revocar" onclick={() => (revocando = a)} />
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {@render mas(delRol.length, verRol, () => (verRol += PASO))}
    {/if}
  {:else if pestana === 'quien'}
    <form class="grid items-end gap-3 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" onsubmit={buscar}>
      <Campo etiqueta="Capacidad" para="acc-cap">
        <select id="acc-cap" class={seleccion} bind:value={capacidad}>
          <option value="" disabled>Qué puede hacer</option>
          {#each porArea as [area, caps] (area)}
            <optgroup label={area}>{#each caps as c (c.codigo)}<option value={c.codigo}>{c.nombre}</option>{/each}</optgroup>
          {/each}
        </select>
      </Campo>
      <Campo etiqueta="Empresa" para="acc-emp" ayuda="Opcional">
        <select id="acc-emp" class={seleccion} bind:value={empresa}>
          <option value={null}>En cualquiera</option>
          {#each (catalogo?.empresas ?? []).filter((e) => e.activo !== false) as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
        </select>
      </Campo>
      <Campo etiqueta="Estación" para="acc-est" ayuda="Opcional">
        <select id="acc-est" class={seleccion} bind:value={estacion}>
          <option value={null}>En cualquiera</option>
          {#each catalogo?.estaciones ?? [] as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
        </select>
      </Campo>
      <Boton variante="principal" type="submit" ocupado={buscando} disabled={!capacidad}>Buscar</Boton>
    </form>

    {#if quienes && !quienes.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Nadie puede hacer eso ahí.</p>
    {:else if quienes}
      <p class="text-sm text-tinta-2">{quienes.length === 1 ? 'Una asignación lo permite.' : `${quienes.length} asignaciones lo permiten.`}</p>
      <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
        {#each quienes.slice(0, verQuien) as q (q.asignacion)}
          <li class={filaUsuario}>
            {@render usuario(q.usuario)}
            <p class="min-w-0 basis-full text-sm @3xl:basis-auto @3xl:flex-1">
              <span class="text-tinta">Por {q.rol}</span>
              <span class="block text-xs text-tinta-3">{q.ambito.agencia ? `Agencia ${q.usuario.agencia ?? q.ambito.agencia}` : describirAmbito(q.ambito, nombres)}</span>
            </p>
          </li>
        {/each}
      </ul>
      {@render mas(quienes.length, verQuien, () => (verQuien += PASO))}
    {/if}
  {:else}
    <p class="text-sm text-tinta-2">Usuarios activos sin ninguna asignación vigente que les conceda algo: sin roles, o con un alcance vacío porque la migración no encontró sus empresas o estaciones. Entran, pero no pueden operar.</p>
    {#if cargandoSin && !sinAlcance}
      <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if sinAlcance && !sinAlcance.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Todos los usuarios activos tienen algo que hacer.</p>
    {:else if sinAlcance}
      <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
        {#each sinAlcance as s (s.id)}
          <li class={filaUsuario}>
            {@render usuario(s)}
            <span class="text-sm text-tinta-2">{s.agencia ? `Agencia ${s.agencia}` : (s.estacion ?? 'Sin estación')}</span>
            <span class="w-28 text-right text-xs text-tinta-3 tabular-nums">{s.asignaciones === 1 ? '1 asignación' : `${s.asignaciones} asignaciones`}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

{#if editando && catalogo}
  <AsignacionDialogo usuarioId={editando.usuario.id} agencia={editando.agencia} {roles} {catalogo} asignacion={editando} onguardado={recargarRol} oncerrar={() => (editando = null)} />
{/if}
{#if revocando}
  <Confirmar titulo="¿Quitarle a {revocando.usuario.username} «{revocando.rol.descripcion || revocando.rol.nombre}»?" accion="Revocar" variante="peligro" {ocupado} onaceptar={revocar} oncerrar={() => (revocando = null)}>
    {alcance(revocando)} Deja de poder hacerlo desde ya.
  </Confirmar>
{/if}
