<script lang="ts">
  /**
   * Administración: el «Administrar» de siempre, en cajas con «Listar» y
   * «Agregar nuevo». Cada quien ve las cajas que le tocan con los enlaces que
   * puede abrir (lo decide el backend). Con `config.editar`, «Personalizar»
   * crea, edita, oculta, ordena, pasa de caja y elimina cajas y enlaces, y
   * decide a qué roles se muestran; todo se guarda al momento.
   */
  import { DropdownMenu } from 'bits-ui'
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import * as api from '#lib/administracion/api.ts'
  import EnlaceDialogo from '#lib/administracion/EnlaceDialogo.svelte'
  import SeccionDialogo from '#lib/administracion/SeccionDialogo.svelte'
  import { vinculo } from '#lib/administracion/destinos.ts'
  import { describirDestino, enlacePayload, moverEnlace, moverSeccion, ordenarEnlaces, ordenDe, repartirEnColumnas, restringido, seccionesVisibles, seccionPayload } from '#lib/dominio/administracion/disposicion.ts'
  import type { Administracion, Enlace, EnlacePayload, Persona, Seccion, SeccionPayload } from '#lib/dominio/administracion/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const ANCHO_COLUMNA = 280
  const SEPARACION = 20
  const MAX_COLUMNAS = 5

  let cajas = $state.raw<Seccion[]>([])
  let puedeConfigurar = $state(false)
  let configurando = $state(false)
  let cargando = $state(false)
  let error = $state('')
  let busqueda = $state('')
  let ancho = $state(0)
  let guardando = $state(false)
  let buscador = $state<HTMLInputElement | null>(null)

  let editandoCaja = $state<{ s: Seccion | null } | null>(null)
  let editandoEnlace = $state<{ caja: Seccion; e: Enlace | null } | null>(null)
  let borrando = $state<{ tipo: 'caja'; s: Seccion } | { tipo: 'enlace'; e: Enlace } | null>(null)

  /** Solo se aplica la respuesta de la última lectura o escritura: una carga lenta no pisa lo guardado. */
  let turno = 0
  function aplicar(r: Administracion, suyo: number) {
    if (suyo !== turno) return
    cajas = r.secciones
    puedeConfigurar = r.puedeConfigurar
  }

  async function cargar() {
    const suyo = ++turno
    cargando = true
    error = ''
    try {
      aplicar(await api.fetchAdministracion(configurando), suyo)
    } catch (e) {
      error = textoDeError(e)
    } finally {
      cargando = false
    }
  }

  /** Corre una escritura; true si se guardó (el error ya se avisó). */
  async function escribir(operacion: () => Promise<Administracion>): Promise<boolean> {
    const suyo = ++turno
    try {
      aplicar(await operacion(), suyo)
      return true
    } catch (e) {
      avisos.error(textoDeError(e))
      return false
    }
  }

  /** Nuevo orden: se ve al instante y se deshace si el servidor no lo acepta. */
  async function ordenar(nuevas: Seccion[]) {
    const antes = cajas
    cajas = nuevas
    if (!(await escribir(() => api.guardarOrden(ordenDe(nuevas))))) {
      cajas = antes
      await cargar()
    }
  }

  async function configurar(si: boolean) {
    busqueda = ''
    configurando = si
    await cargar()
  }

  onMount(() => {
    void cargar()
    const atajo = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key !== '/' || configurando || t?.closest('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      buscador?.focus()
    }
    window.addEventListener('keydown', atajo)
    return () => window.removeEventListener('keydown', atajo)
  })

  const visibles = $derived(configurando ? cajas : seccionesVisibles(cajas, busqueda))
  const totalEnlaces = $derived(visibles.reduce((t, s) => t + s.enlaces.length, 0))
  const cantidadColumnas = $derived(Math.min(MAX_COLUMNAS, Math.max(1, Math.floor((ancho + SEPARACION) / (ANCHO_COLUMNA + SEPARACION)))))
  const columnas = $derived(repartirEnColumnas(visibles, (s) => (configurando ? 3 : 1.5) + s.enlaces.length, cantidadColumnas))
  const quienVe = (audiencia: Persona[] | undefined) => `Solo: ${(audiencia ?? []).map((r) => r.label).join(', ')}`
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  /** Enter en el buscador abre la primera coincidencia. */
  function abrirPrimera() {
    const v = busqueda.trim() ? vinculo(visibles[0]?.enlaces[0]?.abrir) : null
    if (!v) return
    if (v.externo) window.open(v.href, '_blank', 'noopener')
    else void goto(v.href)
  }

  async function alternarEnlace(e: Enlace) {
    const activo = !e.activo
    cajas = cajas.map((s) => ({ ...s, enlaces: s.enlaces.map((x) => (x.id === e.id ? { ...x, activo } : x)) }))
    if (!(await escribir(() => api.guardarEnlace(e.id, enlacePayload(e, { activo }))))) await cargar()
  }

  async function alternarCaja(s: Seccion) {
    const activa = !s.activa
    cajas = cajas.map((x) => (x.id === s.id ? { ...x, activa } : x))
    if (!(await escribir(() => api.guardarSeccion(s.id, seccionPayload(s, { activa }))))) await cargar()
  }

  /** Sube o baja un enlace dentro de su caja. */
  function moverDentro(s: Seccion, e: Enlace, delta: number) {
    const ids = s.enlaces.map((x) => x.id)
    const i = ids.indexOf(e.id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    void ordenar(ordenarEnlaces(cajas, s.id, ids))
  }

  async function conGuardando(operacion: () => Promise<boolean>, cerrar: () => void) {
    guardando = true
    try {
      if (await operacion()) cerrar()
    } finally {
      guardando = false
    }
  }

  function guardarCaja(p: SeccionPayload) {
    const s = editandoCaja?.s
    void conGuardando(() => escribir(() => (s ? api.guardarSeccion(s.id, p) : api.crearSeccion(p))), () => (editandoCaja = null))
  }

  function guardarEnlace(p: EnlacePayload) {
    const ed = editandoEnlace
    if (!ed) return
    void conGuardando(() => escribir(() => (ed.e ? api.guardarEnlace(ed.e.id, p) : api.crearEnlace(ed.caja.id, p))), () => (editandoEnlace = null))
  }

  async function borrar() {
    const b = borrando
    if (!b) return
    await conGuardando(() => escribir(() => (b.tipo === 'caja' ? api.eliminarSeccion(b.s.id) : api.eliminarEnlace(b.e.id))), () => (borrando = null))
  }

  const nuevaCaja = () => (editandoCaja = { s: null })

  const item = 'flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-tinta-2 outline-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-realce data-highlighted:text-tinta'
  const boton = 'grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-realce hover:text-tinta'
</script>

{#snippet botonIcono(icono: string, etiqueta: string, accion: () => void, deshabilitado = false)}
  <button type="button" class={boton} title={etiqueta} aria-label={etiqueta} disabled={deshabilitado} onclick={accion}><Icono nombre={icono} tam={18} /></button>
{/snippet}

<div class="@container mx-auto flex w-full max-w-[96rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    {#if configurando}
      <p class="min-w-0 flex-1 text-sm text-tinta-2">Usa las flechas para ordenar, el ojo para mostrar u ocultar y el lápiz para editar. Cada cambio se guarda al momento.</p>
      <Boton icono="add_box" onclick={nuevaCaja}>Nueva caja</Boton>
      <Boton variante="principal" icono="check" onclick={() => configurar(false)}>Listo</Boton>
    {:else}
      <label class="relative min-w-0 flex-1 @xl:max-w-md">
        <span class="sr-only">Buscar en la administración</span>
        <Icono nombre="search" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input
          bind:this={buscador}
          type="search"
          class="{control} pr-10 pl-9"
          placeholder="Buscar: bus, tarifas, nacionalidades…"
          bind:value={busqueda}
          onkeydown={(e) => {
            if (e.key === 'Enter') abrirPrimera()
            else if (e.key === 'Escape') busqueda = ''
          }} />
        <kbd class="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-linea px-1.5 text-xs text-tinta-3 @lg:block">/</kbd>
      </label>
      <span class="hidden text-sm text-tinta-3 @lg:inline">{plural(totalEnlaces, 'enlace', 'enlaces')} en {plural(visibles.length, 'caja', 'cajas')}</span>
      {#if puedeConfigurar}<Boton class="ml-auto" icono="tune" onclick={() => configurar(true)}>Personalizar</Boton>{/if}
    {/if}
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if cargando && !cajas.length}
    <div class="grid gap-5 @3xl:grid-cols-3" aria-hidden="true">
      {#each [0, 1, 2] as i (i)}<div class="h-48 animate-pulse rounded-lg bg-realce"></div>{/each}
    </div>
  {/if}

  <div class="grid items-start gap-5" style:grid-template-columns="repeat({cantidadColumnas}, minmax(0, 1fr))" bind:clientWidth={ancho}>
    {#each columnas as columna, c (c)}
      <div class="flex min-w-0 flex-col gap-5">
        {#each columna as s (s.id)}
          {@const i = cajas.findIndex((x) => x.id === s.id)}
          <section class="overflow-hidden rounded-lg border border-linea bg-papel {configurando && !s.activa ? 'opacity-60' : ''}" aria-labelledby="caja-{s.id}">
            <header class="flex items-center gap-2.5 border-b border-linea px-3 py-2.5">
              <span class="grid size-8 shrink-0 place-items-center rounded-md bg-asfalto text-papel" aria-hidden="true"><Icono nombre={s.icono} tam={18} /></span>
              <h2 id="caja-{s.id}" class="min-w-0 flex-1 truncate font-semibold">{s.titulo}</h2>
              {#if configurando}
                {#if restringido(s.audiencia)}<span class="text-tinta-3" title={quienVe(s.audiencia)}><Icono nombre="lock-outline" tam={16} /><span class="sr-only">{quienVe(s.audiencia)}</span></span>{/if}
                {@render botonIcono('arrow_upward', `Mover antes la caja ${s.titulo}`, () => ordenar(moverSeccion(cajas, s.id, -1)), i <= 0)}
                {@render botonIcono('arrow_downward', `Mover después la caja ${s.titulo}`, () => ordenar(moverSeccion(cajas, s.id, 1)), i >= cajas.length - 1)}
                {@render botonIcono(s.activa ? 'visibility-outline' : 'visibility-off-outline', s.activa ? `Ocultar la caja ${s.titulo}` : `Mostrar la caja ${s.titulo}`, () => alternarCaja(s))}
                {@render botonIcono('edit-outline', `Editar la caja ${s.titulo}`, () => (editandoCaja = { s }))}
                {@render botonIcono('delete-outline', `Eliminar la caja ${s.titulo}`, () => (borrando = { tipo: 'caja', s }))}
              {:else}
                <span class="text-xs text-tinta-3 tabular-nums">{s.enlaces.length}</span>
              {/if}
            </header>

            {#if configurando}
              <ul class="divide-y divide-linea">
                {#each s.enlaces as e, j (e.id)}
                  {@const roto = !vinculo(e.abrir)}
                  {@const otras = cajas.filter((x) => x.id !== s.id)}
                  <li class="flex items-center gap-1 py-1 pr-1 pl-3 {e.activo ? '' : 'opacity-60'}">
                    <Icono nombre={e.icono} tam={18} class="text-tinta-3" />
                    <span class="ml-1.5 min-w-0 flex-1 truncate text-sm" title={describirDestino(e.abrir)}>{e.etiqueta}</span>
                    {#if roto}<span class="text-rojo" title="Su destino ya no existe"><Icono nombre="link_off" tam={16} /><span class="sr-only">Su destino ya no existe</span></span>{/if}
                    {#if restringido(e.audiencia)}<span class="text-tinta-3" title={quienVe(e.audiencia)}><Icono nombre="lock-outline" tam={16} /><span class="sr-only">{quienVe(e.audiencia)}</span></span>{/if}
                    {@render botonIcono(e.activo ? 'visibility-outline' : 'visibility-off-outline', e.activo ? `Ocultar ${e.etiqueta}` : `Mostrar ${e.etiqueta}`, () => alternarEnlace(e))}
                    {@render botonIcono('edit-outline', `Editar ${e.etiqueta}`, () => (editandoEnlace = { caja: s, e }))}
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger class={boton} aria-label="Más acciones de {e.etiqueta}"><Icono nombre="more_vert" tam={18} /></DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <DropdownMenu.Content align="end" sideOffset={4} class="z-50 max-h-80 w-64 overflow-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
                          <DropdownMenu.Item class={item} disabled={j === 0} onSelect={() => moverDentro(s, e, -1)}><Icono nombre="arrow_upward" tam={18} />Subir</DropdownMenu.Item>
                          <DropdownMenu.Item class={item} disabled={j === s.enlaces.length - 1} onSelect={() => moverDentro(s, e, 1)}><Icono nombre="arrow_downward" tam={18} />Bajar</DropdownMenu.Item>
                          {#if otras.length}
                            <DropdownMenu.Separator class="my-1 h-px bg-linea" />
                            <DropdownMenu.Group>
                              <DropdownMenu.GroupHeading class="px-3 py-1.5 text-xs text-tinta-3">Pasar a la caja</DropdownMenu.GroupHeading>
                              {#each otras as x (x.id)}
                                <DropdownMenu.Item class={item} onSelect={() => ordenar(moverEnlace(cajas, e.id, x.id))}><Icono nombre="drive-file-move-outline" tam={18} />{x.titulo}</DropdownMenu.Item>
                              {/each}
                            </DropdownMenu.Group>
                          {/if}
                          <DropdownMenu.Separator class="my-1 h-px bg-linea" />
                          <DropdownMenu.Item class="{item} text-rojo data-highlighted:text-rojo" onSelect={() => (borrando = { tipo: 'enlace', e })}><Icono nombre="delete-outline" tam={18} />Eliminar enlace</DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  </li>
                {/each}
              </ul>
              <button type="button" class="flex w-full items-center justify-center gap-1.5 border-t border-dashed border-linea-2 py-2.5 text-sm text-tinta-2 hover:bg-realce hover:text-tinta" onclick={() => (editandoEnlace = { caja: s, e: null })}>
                <Icono nombre="add" tam={18} />Agregar enlace
              </button>
            {:else}
              <ul class="flex flex-col py-1">
                {#each s.enlaces as e (e.id)}
                  {@const v = vinculo(e.abrir)}
                  {@const mas = e.agregar ? vinculo(e.agregar) : null}
                  <li class="group flex items-center">
                    {#if v}
                      <a href={v.href} target={v.externo ? '_blank' : undefined} rel={v.externo ? 'noopener noreferrer' : undefined} class="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 px-3 text-sm hover:bg-realce">
                        <Icono nombre={e.icono} tam={18} class="text-tinta-3 group-hover:text-jade" />
                        <span class="min-w-0 flex-1 truncate">{e.etiqueta}</span>
                        <Icono nombre={v.externo ? 'open_in_new' : 'chevron_right'} tam={16} class="text-tinta-3 opacity-0 group-hover:opacity-100" />
                      </a>
                    {:else}
                      <span class="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 px-3 text-sm text-tinta-3 line-through" title="Su destino ya no existe">
                        <Icono nombre={e.icono} tam={18} /><span class="min-w-0 flex-1 truncate">{e.etiqueta}</span>
                      </span>
                    {/if}
                    {#if mas}
                      <a href={mas.href} target={mas.externo ? '_blank' : undefined} rel={mas.externo ? 'noopener noreferrer' : undefined} class="mr-1 grid size-9 place-items-center rounded-md text-tinta-3 hover:bg-jade-suave hover:text-jade" title="Agregar nuevo" aria-label="Agregar en {e.etiqueta}"><Icono nombre="add" tam={18} /></a>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        {/each}
      </div>
    {/each}
  </div>

  {#if !cargando && !visibles.length && !error}
    <div class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
      {#if busqueda}Nada coincide con «{busqueda}».
      {:else if configurando}No hay cajas todavía. <button type="button" class="font-medium text-jade underline-offset-2 hover:underline" onclick={nuevaCaja}>Crea la primera</button>.
      {:else}No tienes cajas de administración a la vista.{/if}
    </div>
  {/if}
</div>

{#if editandoCaja}
  <SeccionDialogo inicial={editandoCaja.s} {guardando} onguardar={guardarCaja} oncerrar={() => (editandoCaja = null)} />
{/if}
{#if editandoEnlace}
  <EnlaceDialogo inicial={editandoEnlace.e} caja={editandoEnlace.caja.titulo} {guardando} onguardar={guardarEnlace} oncerrar={() => (editandoEnlace = null)} />
{/if}
{#if borrando}
  <Confirmar titulo={borrando.tipo === 'caja' ? `¿Eliminar la caja «${borrando.s.titulo}»?` : `¿Eliminar «${borrando.e.etiqueta}»?`} accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={borrar} oncerrar={() => (borrando = null)}>
    {borrando.tipo === 'caja' && borrando.s.enlaces.length ? `Se eliminan también sus ${borrando.s.enlaces.length} enlaces. No se puede deshacer.` : 'No se puede deshacer.'}
  </Confirmar>
{/if}
