<script lang="ts">
  /**
   * Bitácora diaria de los usuarios: quiénes trabajaron el día elegido, con su
   * franja del día y su resumen, y al elegir a alguien su línea de tiempo
   * (sesión, peticiones, pantallas y lo que cambió en el negocio, cada cambio
   * junto a la petición que lo hizo). El día y el usuario van en la dirección.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { fetchDia, fetchDiaDeUsuario } from '#lib/bitacora-diaria/api.ts'
  import { agrupar, desdeDiaIso, diaIso, duracion, esError, hora, lineas, milisegundos, titulo } from '#lib/dominio/bitacora-diaria/formato.ts'
  import type { DiaBitacora, DiaDeUsuario, EntradaDiaria, ResumenUsuario } from '#lib/dominio/bitacora-diaria/tipos.ts'
  import { normalizar } from '#lib/dominio/texto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'

  type Filtro = 'sesion' | 'peticion' | 'pantalla' | 'sondeo' | 'negocio'
  const FILTROS: { id: Filtro; nombre: string }[] = [
    { id: 'sesion', nombre: 'Sesión' },
    { id: 'peticion', nombre: 'Peticiones' },
    { id: 'pantalla', nombre: 'Pantallas' },
    { id: 'sondeo', nombre: 'Automáticas' },
    { id: 'negocio', nombre: 'Negocio' },
  ]
  const ETIQUETA: Record<Filtro, string> = { sesion: 'Sesión', peticion: 'Petición', pantalla: 'Pantalla', sondeo: 'Automática', negocio: 'Negocio' }

  const hoy = diaIso(new Date())
  const fecha = $derived(desdeDiaIso(page.url.searchParams.get('fecha')) ? page.url.searchParams.get('fecha')! : hoy)
  const usuarioId = $derived(Number(page.url.searchParams.get('usuario')) || null)

  let dia = $state.raw<DiaBitacora | null>(null)
  let detalle = $state.raw<DiaDeUsuario | null>(null)
  let cargandoDia = $state(false)
  let cargandoUsuario = $state(false)
  let error = $state('')
  let buscar = $state('')
  let tipos = $state<Filtro[]>(['sesion', 'peticion', 'pantalla', 'negocio'])
  let soloErrores = $state(false)
  let sinConsultas = $state(false)

  function ir(cambios: { fecha?: string; usuario?: number | null }) {
    const q = new URLSearchParams(page.url.search)
    if (cambios.fecha !== undefined) q.set('fecha', cambios.fecha)
    if (cambios.usuario !== undefined) {
      if (cambios.usuario) q.set('usuario', String(cambios.usuario))
      else q.delete('usuario')
    }
    void goto(`?${q}`, { replace: true, reset: false })
  }

  let pedidoDia = 0
  async function cargarDia(f: string) {
    const mio = ++pedidoDia
    cargandoDia = true
    error = ''
    try {
      const d = await fetchDia(f)
      if (mio === pedidoDia) dia = d
    } catch (e) {
      if (mio === pedidoDia) error = textoDeError(e)
    } finally {
      if (mio === pedidoDia) cargandoDia = false
    }
  }

  let pedidoUsuario = 0
  async function cargarUsuario(id: number | null, f: string) {
    const mio = ++pedidoUsuario
    detalle = null
    if (!id) return
    cargandoUsuario = true
    try {
      const d = await fetchDiaDeUsuario(id, f)
      if (mio === pedidoUsuario) detalle = d
    } catch (e) {
      if (mio === pedidoUsuario) error = textoDeError(e)
    } finally {
      if (mio === pedidoUsuario) cargandoUsuario = false
    }
  }

  $effect(() => {
    const f = fecha
    untrack(() => cargarDia(f))
  })
  $effect(() => {
    const id = usuarioId
    const f = fecha
    untrack(() => cargarUsuario(id, f))
  })

  function actualizar() {
    void cargarDia(fecha)
    void cargarUsuario(usuarioId, fecha)
  }

  function moverDia(n: number) {
    const d = desdeDiaIso(fecha)!
    d.setDate(d.getDate() + n)
    const iso = diaIso(d)
    if (iso <= hoy) ir({ fecha: iso })
  }

  const usuarios = $derived.by(() => {
    const q = normalizar(buscar.trim())
    return (dia?.usuarios ?? []).filter((u) => !q || normalizar(u.nombre).includes(q) || normalizar(u.username ?? '').includes(q))
  })

  /** Minutos desde la medianoche de una fecha ISO con su desfase de Guatemala. */
  const minutoDelDia = (iso: string | null) => {
    if (!iso) return null
    const [h, m] = hora(iso).split(':').map(Number)
    return h * 60 + m
  }
  function franja(u: ResumenUsuario) {
    const a = minutoDelDia(u.primera)
    const b = minutoDelDia(u.ultima)
    if (a === null || b === null) return null
    return { izq: (a / 1440) * 100, ancho: Math.max(((b - a) / 1440) * 100, 0.8) }
  }
  const horaCorta = (iso: string | null) => (iso ? hora(iso).slice(0, 5) : '—')

  const cifras = $derived.by(() => {
    const r = detalle?.resumen
    if (!r) return []
    return [
      { etiqueta: 'Tiempo activo', valor: duracion(r.minutosActivos) },
      { etiqueta: 'De / hasta', valor: `${horaCorta(r.primera)} a ${horaCorta(r.ultima)}` },
      { etiqueta: 'Peticiones', valor: String(r.peticiones) },
      { etiqueta: 'Escrituras', valor: String(r.escrituras) },
      { etiqueta: 'Cambios de negocio', valor: String(r.cambios) },
      { etiqueta: 'Pantallas', valor: String(r.pantallas) },
      { etiqueta: 'Sesiones', valor: String(r.sesiones) },
      { etiqueta: 'Errores', valor: String(r.errores), alerta: r.errores > 0 },
    ]
  })
  const operaciones = $derived(Object.entries(detalle?.resumen?.operaciones ?? {}).sort((a, b) => b[1] - a[1]))

  const tipoDe = (e: EntradaDiaria): Filtro => (e.origen === 'negocio' ? 'negocio' : e.tipo)
  function visible(e: EntradaDiaria): boolean {
    if (!tipos.includes(tipoDe(e))) return false
    if (soloErrores && !esError(e)) return false
    if (sinConsultas && e.origen === 'actividad' && e.tipo === 'peticion' && (e.metodo === 'GET' || e.accion?.startsWith('query '))) return false
    return true
  }
  /** Un cambio de negocio se ve junto a su petición aunque la petición quede oculta por los filtros. */
  const grupos = $derived(agrupar(detalle?.entradas ?? []).filter((g) => visible(g.principal) || (tipos.includes('negocio') && g.efectos.length > 0 && !soloErrores)))

  const COLOR: Record<Filtro, string> = { sesion: 'bg-jade', peticion: 'bg-linea-2', pantalla: 'bg-ambar', sondeo: 'bg-realce ring-1 ring-linea-2', negocio: 'bg-jade' }

  function alternar(t: Filtro) {
    tipos = tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t]
  }
</script>

<div class="@container mx-auto flex w-full max-w-[90rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-2">
    <div class="flex items-center rounded-md border border-linea-2 bg-papel">
      <button type="button" class="grid size-10 place-items-center text-tinta-2 hover:text-tinta" aria-label="Día anterior" onclick={() => moverDia(-1)}><Icono nombre="chevron-left" /></button>
      <input type="date" class="h-10 border-x border-linea-2 bg-transparent px-2 text-sm tabular-nums focus:outline-none" max={hoy} value={fecha} aria-label="Día" onchange={(e) => e.currentTarget.value && ir({ fecha: e.currentTarget.value })} />
      <button type="button" class="grid size-10 place-items-center text-tinta-2 hover:text-tinta disabled:opacity-40" aria-label="Día siguiente" disabled={fecha >= hoy} onclick={() => moverDia(1)}><Icono nombre="chevron-right" /></button>
    </div>
    {#if fecha !== hoy}<button type="button" class="h-10 rounded-md px-3 text-sm text-tinta-2 hover:bg-realce" onclick={() => ir({ fecha: hoy })}>Hoy</button>{/if}
    {#if dia}<span class="text-sm text-tinta-3">{dia.guardado ? 'Día cerrado' : 'En curso: el resumen se calcula al momento'}</span>{/if}
    <button type="button" class="ml-auto grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={actualizar}><Icono nombre="refresh" class={cargandoDia || cargandoUsuario ? 'animate-spin' : ''} /></button>
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="grid grid-cols-1 items-start gap-6 @5xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] @5xl:gap-8">
    <section class="min-w-0 flex-col gap-3 @5xl:sticky @5xl:top-20 {usuarioId ? 'hidden @5xl:flex' : 'flex'}" aria-labelledby="bd-usuarios">
      <div class="flex items-baseline justify-between gap-2">
        <h2 id="bd-usuarios" class="font-semibold">Con actividad</h2>
        {#if dia}<span class="text-sm text-tinta-3 tabular-nums">{dia.usuarios.length}</span>{/if}
      </div>
      <div class="relative">
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input class="{control} pl-9" placeholder="Buscar usuario" aria-label="Buscar usuario" bind:value={buscar} />
      </div>
      {#if cargandoDia && !dia}
        <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
      {:else if dia && !usuarios.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">{buscar ? 'Nadie coincide con la búsqueda.' : 'Nadie tuvo actividad registrada este día.'}</p>
      {:else}
        <ul class="flex flex-col gap-1" aria-label="Usuarios">
          {#each usuarios as u (u.usuarioId)}
            {@const fr = franja(u)}
            <li>
              <button
                type="button"
                class="relative flex w-full flex-col gap-1.5 rounded-md px-3 py-2.5 text-left {u.usuarioId === usuarioId ? 'bg-jade-suave' : 'hover:bg-realce'}"
                aria-current={u.usuarioId === usuarioId ? 'true' : undefined}
                onclick={() => ir({ usuario: u.usuarioId })}>
                {#if u.usuarioId === usuarioId}<span class="absolute inset-y-0 left-0 w-1 rounded-l-md bg-jade" aria-hidden="true"></span>{/if}
                <span class="flex items-baseline justify-between gap-2">
                  <span class="min-w-0 truncate font-medium">{u.nombre}</span>
                  <span class="shrink-0 text-xs text-tinta-3 tabular-nums">{duracion(u.minutosActivos)}</span>
                </span>
                <span class="relative h-1.5 w-full rounded-full bg-realce" aria-hidden="true">
                  {#if fr}<span class="absolute inset-y-0 rounded-full {u.errores ? 'bg-rojo' : 'bg-jade'}" style:left="{fr.izq}%" style:width="{fr.ancho}%"></span>{/if}
                </span>
                <span class="flex items-center justify-between gap-2 text-xs text-tinta-3">
                  <span class="tabular-nums">{horaCorta(u.primera)} a {horaCorta(u.ultima)}</span>
                  <span class="flex gap-2">
                    {#if u.cambios}<span class="text-jade">{u.cambios} {u.cambios === 1 ? 'cambio' : 'cambios'}</span>{/if}
                    {#if u.errores}<span class="text-rojo">{u.errores} {u.errores === 1 ? 'error' : 'errores'}</span>{/if}
                  </span>
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="min-w-0 flex-col gap-4 {usuarioId ? 'flex' : 'hidden @5xl:flex'}" aria-label="Línea de tiempo">
      {#if !usuarioId}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Elija a alguien para ver todo lo que hizo ese día.</p>
      {:else if cargandoUsuario && !detalle}
        <div class="h-96 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
      {:else if detalle}
        <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" class="-ml-2 grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce @5xl:hidden" aria-label="Volver a la lista" onclick={() => ir({ usuario: null })}><Icono nombre="arrow-back" /></button>
          <h2 class="text-xl font-semibold">{detalle.usuario.nombre ?? detalle.usuario.username ?? `Usuario ${detalle.usuario.id}`}</h2>
          {#if detalle.usuario.username}<span class="text-sm text-tinta-3">{detalle.usuario.username}</span>{/if}
        </header>

        {#if cifras.length}
          <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-linea bg-linea @2xl:grid-cols-4">
            {#each cifras as c (c.etiqueta)}
              <div class="bg-papel px-3 py-2.5">
                <dt class="text-xs text-tinta-3">{c.etiqueta}</dt>
                <dd class="text-lg font-semibold tabular-nums {c.alerta ? 'text-rojo' : ''}">{c.valor}</dd>
              </div>
            {/each}
          </dl>
        {/if}
        {#if operaciones.length}
          <ul class="flex flex-wrap gap-1.5 text-xs" aria-label="Operaciones del día">
            {#each operaciones as [op, n] (op)}<li class="rounded-full bg-realce px-2.5 py-1">{op} <span class="font-semibold tabular-nums">{n}</span></li>{/each}
          </ul>
        {/if}

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-linea py-3">
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Qué mostrar">
            {#each FILTROS as t (t.id)}
              <button type="button" class="h-8 rounded-full border px-3 text-sm {tipos.includes(t.id) ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:border-tinta-3'}" aria-pressed={tipos.includes(t.id)} onclick={() => alternar(t.id)}>{t.nombre}</button>
            {/each}
          </div>
          <Interruptor activo={soloErrores} oncambio={(v) => (soloErrores = v)}>Solo errores</Interruptor>
          <Interruptor activo={sinConsultas} oncambio={(v) => (sinConsultas = v)}>Ocultar consultas</Interruptor>
        </div>

        {#if detalle.cortada}<p class="rounded-md bg-ambar-suave p-3 text-sm">El día tiene más entradas de las que se muestran: se ven las primeras {detalle.entradas.length}.</p>{/if}

        {#if !grupos.length}
          <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No hay entradas con estos filtros.</p>
        {:else}
          <ol class="flex flex-col">
            {#each grupos as g (g.clave)}
              {@const e = g.principal}
              {@const malo = esError(e)}
              {@const ls = lineas(e)}
              <li class="grid grid-cols-[4.25rem_0.75rem_minmax(0,1fr)] gap-x-3 {malo ? 'bg-rojo-suave/60' : ''}">
                <time class="pt-2.5 text-right text-xs text-tinta-3 tabular-nums" datetime={e.fecha}>{hora(e.fecha)}</time>
                <span class="relative flex justify-center" aria-hidden="true">
                  <span class="absolute inset-y-0 w-px bg-linea"></span>
                  <span class="relative mt-3.5 size-2.5 rounded-full {malo ? 'bg-rojo' : COLOR[tipoDe(e)]}"></span>
                </span>
                <div class="min-w-0 py-2">
                  <p class="flex flex-wrap items-baseline gap-x-2">
                    <span class="text-xs text-tinta-3">{ETIQUETA[tipoDe(e)]}</span>
                    <span class="font-medium">{titulo(e)}</span>
                    {#if e.origen === 'actividad' && e.estado}<span class="text-xs tabular-nums {e.estado >= 400 ? 'text-rojo' : 'text-tinta-3'}">{e.estado}</span>{/if}
                    {#if e.origen === 'actividad' && e.tipo === 'peticion' && e.duracionMs !== null}<span class="text-xs text-tinta-3">{milisegundos(e.duracionMs)}</span>{/if}
                  </p>
                  {#if ls.length}
                    <ul class="text-xs text-tinta-2">{#each ls as l, i (i)}<li class="break-words">{l}</li>{/each}</ul>
                  {/if}
                  {#if g.efectos.length}
                    <ul class="mt-1.5 flex flex-col gap-1 border-l-2 border-jade/50 pl-3">
                      {#each g.efectos as ef, i (i)}
                        {@const le = lineas(ef)}
                        <li class="text-sm">
                          {titulo(ef)}
                          {#if le.length}<ul class="text-xs text-tinta-2">{#each le as l, j (j)}<li class="break-words">{l}</li>{/each}</ul>{/if}
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              </li>
            {/each}
          </ol>
        {/if}
      {/if}
    </section>
  </div>
</div>
