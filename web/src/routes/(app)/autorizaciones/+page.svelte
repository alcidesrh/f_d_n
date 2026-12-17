<script lang="ts">
  /**
   * Autorizaciones, pases de un solo uso para lo que una regla impide:
   * - Por resolver: las pendientes que puedo aprobar o rechazar.
   * - Mis solicitudes: las que pedí, con su estado.
   * - Historial: todas las de mi alcance de aprobación, por estado.
   * `?vista=` elige la vista y `?id=` pone esa autorización arriba. Se
   * refresca sola con cada aviso.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { fetchAutorizacion, fetchAutorizaciones, retirar } from '#lib/autorizacion/api.ts'
  import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
  import { ESTADOS } from '#lib/autorizacion/reglas.ts'
  import Resolver from '#lib/autorizacion/Resolver.svelte'
  import Tarjeta from '#lib/autorizacion/Tarjeta.svelte'
  import type { Autorizacion, EstadoAutorizacion, PaginaAutorizaciones, VistaAutorizaciones } from '#lib/autorizacion/tipos.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'

  const VACIO: Record<VistaAutorizaciones, string> = {
    'por-resolver': 'No hay autorizaciones esperando su respuesta.',
    mias: 'No ha pedido autorizaciones. Se piden desde la operación que una regla le impide, como anular, reasignar o emitir cortesías.',
    todas: 'No hay autorizaciones con este filtro.',
  }

  const aprueba = $derived(!!autorizaciones.resumen?.aprueba)
  const vistas = $derived([
    ...(aprueba ? [{ id: 'por-resolver' as const, nombre: autorizaciones.resumen?.porResolver ? `Por resolver (${autorizaciones.resumen.porResolver})` : 'Por resolver' }] : []),
    { id: 'mias' as const, nombre: 'Mis solicitudes' },
    ...(aprueba ? [{ id: 'todas' as const, nombre: 'Historial' }] : []),
  ])

  let vista = $state<VistaAutorizaciones | null>(null)
  let estado = $state<EstadoAutorizacion | null>(null)
  let pagina = $state.raw<PaginaAutorizaciones | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let destacada = $state.raw<Autorizacion | null>(null)
  let resolviendo = $state<{ a: Autorizacion; como: 'aprobar' | 'rechazar' } | null>(null)
  let bitacora = $state<number | null>(null)

  const yo = $derived(chat.yo?.id ?? null)
  const items = $derived((pagina?.items ?? []).filter((a) => a.id !== destacada?.id))
  const paginas = $derived(pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1)
  const idPedido = $derived(Number(urlActual().searchParams.get('id')) || null)

  let pedido = 0
  async function cargar(v: VistaAutorizaciones, e: EstadoAutorizacion | null, n = 1, silencioso = false) {
    const mio = ++pedido
    cargando = true
    if (!silencioso) error = ''
    try {
      const p = await fetchAutorizaciones(v, v === 'por-resolver' ? null : e, n, silencioso)
      if (mio === pedido) pagina = p
    } catch (err) {
      if (mio === pedido && !silencioso) error = textoDeError(err) || 'No se pudieron cargar las autorizaciones.'
    } finally {
      if (mio === pedido) cargando = false
    }
  }

  async function cargarDestacada(id: number | null) {
    if (!id) return void (destacada = null)
    try {
      destacada = await fetchAutorizacion(id)
    } catch (err) {
      destacada = null
      avisos.error(textoDeError(err) || 'No se encontró esa autorización.')
    }
  }

  function elegirVista(v: VistaAutorizaciones) {
    vista = v
    pagina = null
    const q = new URLSearchParams(urlActual().search)
    q.set('vista', v)
    void goto(`?${q}`, { replace: true, shallow: true })
  }

  $effect(() => {
    const v = vista
    const e = estado
    if (v) untrack(() => void cargar(v, e))
  })
  $effect(() => {
    const id = idPedido
    untrack(() => void cargarDestacada(id))
  })

  // Cada aviso (pedida, resuelta, retirada) refresca lo que se ve.
  let visto = autorizaciones.cambios
  $effect(() => {
    const n = autorizaciones.cambios
    if (n === visto) return
    visto = n
    untrack(() => {
      if (vista) void cargar(vista, estado, pagina?.pagina ?? 1, true)
      if (destacada) void cargarDestacada(destacada.id)
    })
  })

  onMount(async () => {
    await autorizaciones.cargarResumen()
    const pedida = urlActual().searchParams.get('vista') as VistaAutorizaciones | null
    vista = pedida && vistas.some((v) => v.id === pedida) ? pedida : autorizaciones.resumen?.porResolver ? 'por-resolver' : 'mias'
  })

  function alResolver(a: Autorizacion) {
    resolviendo = null
    if (destacada?.id === a.id) destacada = a
    autorizaciones.alAvisar()
  }

  async function retirarla(a: Autorizacion) {
    try {
      const r = await retirar(a.id)
      avisos.info(`Autorización N.º ${r.id} retirada`)
      if (destacada?.id === r.id) destacada = r
      autorizaciones.alAvisar()
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo retirar la autorización.')
    }
  }
</script>

{#snippet tarjeta(a: Autorizacion, resaltar = false)}
  <Tarjeta {a} destacada={resaltar} propia={a.solicitante.id === yo} onresolver={(x, como) => (resolviendo = { a: x, como })} onretirar={retirarla} onbitacora={(x) => (bitacora = x.id)} />
{/snippet}

<div class="@container mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <p class="max-w-prose text-sm text-tinta-2">
    Un pase de un solo uso para lo que una regla le impide: sin el permiso, pasado su límite diario o con la salida ya pasada de hora. Se pide desde la operación bloqueada; aprobada, repita la operación.
  </p>

  <div class="flex flex-wrap items-center gap-3">
    {#if vista && vistas.length > 1}
      <Segmentado etiqueta="Vista" opciones={vistas} valor={vista} onelegir={elegirVista} />
    {/if}
    {#if vista && vista !== 'por-resolver'}
      <label class="w-full @lg:ml-auto @lg:w-56">
        <span class="sr-only">Estado</span>
        <select class={seleccion} value={estado ?? ''} onchange={(e) => (estado = (e.currentTarget.value || null) as EstadoAutorizacion | null)}>
          <option value="">Todos los estados</option>
          {#each Object.entries(ESTADOS) as [valor, { etiqueta }] (valor)}<option value={valor}>{etiqueta}</option>{/each}
        </select>
      </label>
    {/if}
  </div>

  {#if destacada}{@render tarjeta(destacada, true)}{/if}

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !pagina}
    <div class="flex flex-col gap-3" aria-hidden="true">
      {#each [0, 1] as i (i)}<div class="h-40 animate-pulse rounded-lg bg-realce"></div>{/each}
    </div>
  {:else if !items.length}
    <div class="flex flex-col items-center gap-2 py-12 text-center">
      <Icono nombre="verified-user-outline" tam={36} class="text-tinta-3" />
      <p class="max-w-sm text-sm text-tinta-3">{VACIO[vista ?? 'mias']}</p>
    </div>
  {:else}
    <div class="flex flex-col gap-3 transition-opacity {cargando ? 'opacity-60' : ''}">
      {#each items as a (a.id)}{@render tarjeta(a)}{/each}
    </div>
    {#if paginas > 1 && vista}
      <nav class="flex items-center justify-center gap-2" aria-label="Páginas">
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={pagina.pagina <= 1} aria-label="Página anterior" onclick={() => vista && cargar(vista, estado, pagina!.pagina - 1)}><Icono nombre="chevron-left" /></button>
        <span class="min-w-28 text-center text-sm tabular-nums">Página {pagina.pagina} de {paginas}</span>
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={pagina.pagina >= paginas} aria-label="Página siguiente" onclick={() => vista && cargar(vista, estado, pagina!.pagina + 1)}><Icono nombre="chevron-right" /></button>
      </nav>
    {/if}
  {/if}
</div>

{#if resolviendo}
  <Resolver a={resolviendo.a} como={resolviendo.como} onresuelta={alResolver} oncerrar={() => (resolviendo = null)} />
{/if}
{#if bitacora !== null}
  <BitacoraDialogo tipo="autorizacion" id={bitacora} oncerrar={() => (bitacora = null)} />
{/if}
