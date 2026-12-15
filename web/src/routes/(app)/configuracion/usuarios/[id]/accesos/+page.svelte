<script lang="ts">
  /**
   * Accesos de un usuario: sus asignaciones (rol, alcance, vigencia, motivo,
   * quién la otorgó) y lo que en efecto puede hacer, con el rol que se lo da.
   * Aquí se otorga, modifica o revoca (con `iam.asignar`, sin escalar
   * privilegios) y se activa o desactiva al usuario si quien mira lo domina.
   * Cada cambio queda en su bitácora.
   */
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import * as api from '#lib/acceso/api.ts'
  import AsignacionDialogo from '#lib/acceso/AsignacionDialogo.svelte'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import { describirAmbito } from '#lib/dominio/acceso/reglas.ts'
  import type { AccesosUsuario, Ambito, Asignacion, CapacidadEfectiva, CatalogoAcceso, Rol } from '#lib/dominio/acceso/tipos.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'

  const id = $derived(Number(page.params.id))
  let datos = $state.raw<AccesosUsuario | null>(null)
  let catalogo = $state.raw<CatalogoAcceso | null>(null)
  let roles = $state.raw<Rol[]>([])
  let cargando = $state(true)
  let error = $state('')
  let dialogo = $state<{ asignacion: Asignacion | null } | null>(null)
  let bitacora = $state(false)
  let eligiendo = $state(false)
  let elegidas = $state<number[]>([])
  let confirmando = $state<{ tipo: 'revocar'; asignaciones: Asignacion[] } | { tipo: 'activar' } | null>(null)
  let ocupado = $state(false)
  let pedido = 0

  const revocables = $derived((datos?.asignaciones ?? []).filter((a) => a.puedeEditar))
  const nombres = $derived({
    empresas: new Map((catalogo?.empresas ?? []).map((e) => [e.id, e.nombre])),
    estaciones: new Map((catalogo?.estaciones ?? []).map((e) => [e.id, e.nombre])),
    agencia: datos?.usuario.agencia?.nombre ?? null,
  })
  const porArea = $derived.by(() => {
    const grupos = new Map<string, CapacidadEfectiva[]>()
    for (const c of datos?.efectivo ?? []) {
      const g = grupos.get(c.area)
      if (g) g.push(c)
      else grupos.set(c.area, [c])
    }
    return [...grupos]
  })
  const volverA = enlace('entity-list', { entity: 'usuario' })

  async function cargar(usuario: number) {
    const n = ++pedido
    cargando = true
    error = ''
    eligiendo = false
    elegidas = []
    try {
      const [d, c, r] = await Promise.all([api.fetchAccesos(usuario), catalogo ?? api.fetchCatalogo(), roles.length ? roles : api.fetchRoles()])
      if (n !== pedido) return
      datos = d
      catalogo = c
      roles = r
    } catch (e) {
      if (n === pedido) error = textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    if (Number.isInteger(id)) void cargar(id)
    else {
      error = 'Ese usuario no existe.'
      cargando = false
    }
  })

  const describir = (a: Ambito) => describirAmbito(a, nombres)
  function alcance(a: Asignacion): string {
    if (a.agencia) return `Agencia ${a.agencia} y las empresas que vende`
    return describirAmbito({ empresas: a.empresas?.map((e) => e.id) ?? null, estaciones: a.estaciones?.map((e) => e.id) ?? null }, nombres)
  }
  const nombreRol = (a: Asignacion) => a.rol.descripcion || a.rol.nombre
  const vigencia = (a: Asignacion) => (a.desde || a.hasta ? `Del ${a.desde ? fechaCorta(a.desde) : 'inicio'} al ${a.hasta ? fechaCorta(a.hasta) : 'sin fin'}` : '')

  function alternarEleccion() {
    eligiendo = !eligiendo
    elegidas = []
  }
  const marcar = (a: number, si: boolean) => (elegidas = si ? [...elegidas, a] : elegidas.filter((x) => x !== a))

  /** Revoca una a una (cada una con su bitácora y su permiso) y sigue si una falla. */
  async function revocar(asignaciones: Asignacion[]) {
    ocupado = true
    let hechas = 0
    let motivo = ''
    for (const a of asignaciones) {
      try {
        datos = await api.revocar(a.id)
        hechas++
      } catch (e) {
        motivo = textoDeError(e)
      }
    }
    ocupado = false
    confirmando = null
    eligiendo = false
    elegidas = []
    if (hechas) avisos.exito(hechas === 1 ? 'Rol revocado.' : `${hechas} asignaciones revocadas.`)
    if (hechas < asignaciones.length) avisos.error(`${asignaciones.length - hechas} sin revocar. ${motivo}`)
  }

  async function cambiarActivo() {
    const u = datos?.usuario
    if (!u) return
    ocupado = true
    try {
      datos = await api.activar(u.id, !u.activo)
      avisos.exito(datos.usuario.activo ? 'Usuario activado.' : 'Usuario desactivado.')
      confirmando = null
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }
</script>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if volverA}<div><Boton variante="quieto" tam="sm" icono="arrow-back" href={volverA}>Usuarios</Boton></div>{/if}

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if cargando && !datos}
    <div class="h-28 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if datos && catalogo}
    {@const u = datos.usuario}
    <header class="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-linea bg-papel p-4">
      <div class="min-w-0 flex-1">
        <p class="truncate text-xl font-semibold">{u.nombre || u.username}</p>
        <p class="truncate text-sm text-tinta-2">
          @{u.username}{#if u.agencia}, agencia {u.agencia.nombre}{:else if u.estacion}, trabaja en {u.estacion.nombre}{/if}
        </p>
      </div>
      <Pastilla etiqueta={u.activo ? 'Activo' : 'Desactivado'} severidad={u.activo ? 'success' : 'danger'} />
      {#if datos.puede.activar}
        <Boton variante={u.activo ? 'peligro' : 'normal'} tam="sm" onclick={() => (confirmando = { tipo: 'activar' })}>{u.activo ? 'Desactivar' : 'Activar'}</Boton>
      {/if}
      <Boton variante="quieto" tam="sm" icono="history" onclick={() => (bitacora = true)}>Bitácora</Boton>
    </header>

    <section class="flex flex-col gap-3" aria-labelledby="t-asignaciones">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="t-asignaciones" class="flex-1 font-semibold">Asignaciones</h2>
        {#if revocables.length}
          {#if eligiendo}
            <Boton variante="quieto" tam="sm" onclick={() => (elegidas = elegidas.length === revocables.length ? [] : revocables.map((a) => a.id))}>{elegidas.length === revocables.length ? 'Ninguna' : 'Todas'}</Boton>
            {#if elegidas.length}<Boton variante="peligro" tam="sm" onclick={() => (confirmando = { tipo: 'revocar', asignaciones: revocables.filter((a) => elegidas.includes(a.id)) })}>Revocar {elegidas.length}</Boton>{/if}
          {/if}
          <Boton variante="quieto" tam="sm" onclick={alternarEleccion}>{eligiendo ? 'Listo' : 'Elegir varias'}</Boton>
        {/if}
        {#if datos.puede.asignar}<Boton variante="principal" tam="sm" icono="add" onclick={() => (dialogo = { asignacion: null })}>Otorgar rol</Boton>{/if}
      </div>

      {#if !datos.asignaciones.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Sin asignaciones: solo puede entrar, usar el chat y ver lo que es de todos.</p>
      {:else}
        <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
          {#each datos.asignaciones as a (a.id)}
            <li class="relative flex items-start gap-3 py-3 pr-3 pl-5 {a.vigente ? '' : 'text-tinta-2'}">
              <span class="absolute inset-y-0 left-0 w-1 {a.vigente ? 'bg-jade' : 'bg-linea-2'}" aria-hidden="true"></span>
              {#if eligiendo && a.puedeEditar}
                <input type="checkbox" class="mt-1 size-4 accent-jade" aria-label="Elegir {nombreRol(a)}" checked={elegidas.includes(a.id)} onchange={(e) => marcar(a.id, e.currentTarget.checked)} />
              {/if}
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-2">
                  <span class="font-medium {a.vigente ? 'text-tinta' : ''}">{nombreRol(a)}</span>
                  {#if a.rol.descripcion}<code class="text-xs text-tinta-3">{a.rol.nombre}</code>{/if}
                  {#if a.rol.sistema}<Pastilla etiqueta="Sistema" severidad="contrast" />{/if}
                  {#if !a.vigente}<Pastilla etiqueta="No vigente" severidad="secondary" />{/if}
                </p>
                <p class="text-sm">{alcance(a)}</p>
                <p class="text-xs text-tinta-3">
                  {#if vigencia(a)}{vigencia(a)}. {/if}{a.otorgadaPor ? `La otorgó ${a.otorgadaPor}` : 'Vino de la migración'} el {fechaCorta(a.modificada)}.{#if a.motivo}{' '}{a.motivo}{/if}
                </p>
              </div>
              {#if a.puedeEditar && !eligiendo}
                <div class="flex gap-1">
                  <Boton variante="quieto" tam="sm" icono="edit-outline" aria-label="Modificar {nombreRol(a)}" title="Modificar" onclick={() => (dialogo = { asignacion: a })} />
                  <Boton variante="quieto" tam="sm" icono="remove-moderator-outline" class="text-rojo" aria-label="Revocar {nombreRol(a)}" title="Revocar" onclick={() => (confirmando = { tipo: 'revocar', asignaciones: [a] })} />
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="t-efectivo">
      <div class="flex flex-wrap items-baseline gap-2">
        <h2 id="t-efectivo" class="flex-1 font-semibold">Lo que puede hacer</h2>
        <span class="text-sm text-tinta-3 tabular-nums">{datos.efectivo.length} capacidades vigentes</span>
      </div>
      {#if !datos.efectivo.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Nada: ninguna asignación vigente le concede algo, o su alcance está vacío.</p>
      {:else}
        <div class="grid gap-4 @3xl:grid-cols-2">
          {#each porArea as [area, caps] (area)}
            <div class="overflow-hidden rounded-lg border border-linea bg-papel">
              <h3 class="border-b border-linea bg-anden px-4 py-2 text-sm font-semibold">{area}</h3>
              <ul class="divide-y divide-linea">
                {#each caps as c (c.codigo)}
                  <li class="px-4 py-2">
                    <p class="text-sm">{c.nombre}</p>
                    <p class="text-xs text-tinta-3">{[...new Set(c.ambitos.map(describir))].join('; ')}. Por {c.roles.join(', ')}.</p>
                  </li>
                {/each}
              </ul>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    {#if dialogo}
      <AsignacionDialogo usuarioId={id} agencia={u.agencia?.nombre ?? null} {roles} {catalogo} asignacion={dialogo.asignacion} onguardado={(r) => (datos = r)} oncerrar={() => (dialogo = null)} />
    {/if}
    {#if bitacora}<BitacoraDialogo tipo="usuario" {id} oncerrar={() => (bitacora = false)} />{/if}
    {#if confirmando?.tipo === 'activar'}
      <Confirmar
        titulo={u.activo ? `¿Desactivar a ${u.username}?` : `¿Activar a ${u.username}?`}
        accion={u.activo ? 'Desactivar' : 'Activar'}
        variante={u.activo ? 'peligro' : 'principal'}
        {ocupado}
        onaceptar={cambiarActivo}
        oncerrar={() => (confirmando = null)}>
        {u.activo ? 'No podrá entrar y sus sesiones abiertas se cierran. Sus asignaciones se conservan.' : 'Vuelve a entrar con sus asignaciones.'}
      </Confirmar>
    {:else if confirmando?.tipo === 'revocar'}
      {@const lista = confirmando.asignaciones}
      <Confirmar
        titulo={lista.length === 1 ? `¿Revocar «${nombreRol(lista[0])}»?` : `¿Revocar ${lista.length} asignaciones?`}
        accion={lista.length === 1 ? 'Revocar' : `Revocar ${lista.length}`}
        variante="peligro"
        {ocupado}
        onaceptar={() => revocar(lista)}
        oncerrar={() => (confirmando = null)}>
        {lista.length === 1 ? `${alcance(lista[0])}. Deja de poder hacerlo desde ya.` : 'Deja de poder hacer lo que concedían desde ya.'}
      </Confirmar>
    {/if}
  {/if}
</div>
