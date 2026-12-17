<script lang="ts">
  /**
   * Afectaciones de la logística: lo que impide operar (una estación sin
   * internet, un bus averiado, falta de insumos). Abiertas son las que me toca
   * atender o supervisar; el centinela avisa e insiste hasta que se resuelven.
   * `?vista=` elige la vista y `?id=` pone esa afectación arriba. Se refresca
   * sola cada minuto mientras está a la vista.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { fetchAfectacion, fetchAfectaciones } from '#lib/afectacion/api.ts'
  import Atender from '#lib/afectacion/Atender.svelte'
  import Reportar from '#lib/afectacion/Reportar.svelte'
  import Tarjeta from '#lib/afectacion/Tarjeta.svelte'
  import type { Afectacion, PaginaAfectaciones, VistaAfectaciones } from '#lib/dominio/afectacion/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  const REFRESCO_MS = 60_000
  const VISTAS: { id: VistaAfectaciones; nombre: string }[] = [
    { id: 'abiertas', nombre: 'Abiertas' },
    { id: 'resueltas', nombre: 'Resueltas' },
    { id: 'todas', nombre: 'Todas' },
  ]
  const VACIO: Record<VistaAfectaciones, string> = {
    abiertas: 'No hay afectaciones abiertas que le toquen.',
    resueltas: 'Todavía no hay afectaciones resueltas que le toquen.',
    todas: 'No hay afectaciones que le toquen.',
  }

  const pedida = untrack(() => urlActual().searchParams.get('vista') as VistaAfectaciones | null)
  let vista = $state<VistaAfectaciones>(VISTAS.some((v) => v.id === pedida) ? pedida! : 'abiertas')
  let pagina = $state.raw<PaginaAfectaciones | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let ahora = $state(new Date())
  let destacada = $state.raw<Afectacion | null>(null)
  let reportando = $state(false)
  let atendiendo = $state<{ a: Afectacion; como: 'editar' | 'resolver' } | null>(null)

  const idPedido = $derived(Number(urlActual().searchParams.get('id')) || null)
  const items = $derived((pagina?.filas ?? []).filter((a) => a.id !== destacada?.id))
  const paginas = $derived(pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1)

  let pedido = 0
  async function cargar(v: VistaAfectaciones, n = 1, silencioso = false) {
    const mio = ++pedido
    cargando = true
    if (!silencioso) error = ''
    try {
      const p = await fetchAfectaciones(v, null, n, silencioso)
      if (mio === pedido) {
        pagina = p
        error = ''
      }
    } catch (err) {
      if (mio === pedido && !silencioso) error = textoDeError(err) || 'No se pudieron cargar las afectaciones.'
    } finally {
      if (mio === pedido) cargando = false
      ahora = new Date()
    }
  }

  async function cargarDestacada(id: number | null) {
    if (!id) return void (destacada = null)
    try {
      destacada = await fetchAfectacion(id)
    } catch (err) {
      destacada = null
      avisos.error(textoDeError(err) || 'No se encontró esa afectación.')
    }
  }

  function conQuery(cambios: Record<string, string>) {
    const q = new URLSearchParams(urlActual().search)
    for (const [k, v] of Object.entries(cambios)) q.set(k, v)
    void goto(`?${q}`, { replace: true, shallow: true })
  }

  function elegirVista(v: VistaAfectaciones) {
    vista = v
    pagina = null
    conQuery({ vista: v })
  }

  $effect(() => {
    const v = vista
    untrack(() => void cargar(v))
  })
  $effect(() => {
    const id = idPedido
    untrack(() => void cargarDestacada(id))
  })

  onMount(() => {
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible') void cargar(vista, pagina?.pagina ?? 1, true)
    }, REFRESCO_MS)
    return () => clearInterval(reloj)
  })

  function alReportar(a: Afectacion) {
    reportando = false
    destacada = a
    conQuery({ id: String(a.id) })
    void cargar(vista, 1, true)
  }

  function alAtender(a: Afectacion) {
    atendiendo = null
    if (destacada?.id === a.id) destacada = a
    void cargar(vista, pagina?.pagina ?? 1, true)
  }
</script>

{#snippet tarjeta(a: Afectacion, resaltar = false)}
  <Tarjeta {a} {ahora} destacada={resaltar} oneditar={(x) => (atendiendo = { a: x, como: 'editar' })} onresolver={(x) => (atendiendo = { a: x, como: 'resolver' })} />
{/snippet}

<div class="@container mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <p class="max-w-prose text-sm text-tinta-2">
    Lo que impide operar: una estación sin internet, un bus averiado, la falta de insumos. Quien la atiende recibe el aviso enseguida, y si no se resuelve se insiste y se escala.
  </p>

  <div class="flex flex-wrap items-center gap-3">
    <Segmentado etiqueta="Vista" opciones={VISTAS} valor={vista} onelegir={elegirVista} />
    <div class="ml-auto flex items-center gap-2">
      {#if pagina?.puede.tipos}<Boton variante="quieto" href="/lista/tipo-afectacion">Tipos</Boton>{/if}
      <Boton variante="principal" icono="add" onclick={() => (reportando = true)}>Reportar</Boton>
    </div>
  </div>

  {#if destacada}{@render tarjeta(destacada, true)}{/if}

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !pagina}
    <div class="flex flex-col gap-3" aria-hidden="true">
      {#each [0, 1] as i (i)}<div class="h-40 animate-pulse rounded-lg bg-realce"></div>{/each}
    </div>
  {:else if !items.length}
    {#if !destacada}
      <div class="flex flex-col items-center gap-2 py-12 text-center">
        <Icono nombre="report-outline" tam={36} class="text-tinta-3" />
        <p class="max-w-sm text-sm text-tinta-3">{VACIO[vista]}</p>
      </div>
    {/if}
  {:else}
    <div class="flex flex-col gap-3 transition-opacity {cargando ? 'opacity-60' : ''}">
      {#each items as a (a.id)}{@render tarjeta(a)}{/each}
    </div>
    {#if paginas > 1}
      <nav class="flex items-center justify-center gap-2" aria-label="Páginas">
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={pagina.pagina <= 1} aria-label="Página anterior" onclick={() => cargar(vista, pagina!.pagina - 1)}><Icono nombre="chevron-left" /></button>
        <span class="min-w-28 text-center text-sm tabular-nums">Página {pagina.pagina} de {paginas}</span>
        <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={pagina.pagina >= paginas} aria-label="Página siguiente" onclick={() => cargar(vista, pagina!.pagina + 1)}><Icono nombre="chevron-right" /></button>
      </nav>
    {/if}
  {/if}
</div>

{#if reportando}<Reportar onreportada={alReportar} oncerrar={() => (reportando = false)} />{/if}
{#if atendiendo}<Atender a={atendiendo.a} como={atendiendo.como} onatendida={alAtender} oncerrar={() => (atendiendo = null)} />{/if}
