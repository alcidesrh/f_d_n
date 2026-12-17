<script lang="ts">
  /**
   * El manual de uso (ADR-083): el índice de temas y tutoriales a un lado
   * (plegable en el teléfono) y la entrada elegida. Sin entrada, la portada
   * con los temas principales. Un tema muestra lo que tiene dentro; un
   * tutorial, su contenido y el anterior y el siguiente en orden de lectura.
   * Quien tiene `manual.editar` ve además los borradores, marcados.
   */
  import { page } from '$app/state'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { ancestros, construirArbol, filtrar, iconoDe, recorrer, vecinos } from '#lib/dominio/manual/reglas.ts'
  import type { EntradaDetalle, EntradaIndice } from '#lib/dominio/manual/tipos.ts'
  import { fetchEntrada, fetchIndice } from '#lib/manual/api.ts'
  import Bloques from '#lib/manual/Bloques.svelte'
  import Indice from '#lib/manual/Indice.svelte'
  import Tarjetas from '#lib/manual/Tarjetas.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'

  const id = $derived(page.params.id ? Number(page.params.id) : null)

  let entradas = $state.raw<EntradaIndice[]>([])
  let puedeEditar = $state(false)
  let cargandoIndice = $state(true)
  let errorIndice = $state('')
  const arbol = $derived(construirArbol(entradas))
  /** Solo llegan a quien edita. */
  const borradores = $derived(entradas.filter((e) => !e.visible).length)
  let busqueda = $state('')
  const visibles = $derived(filtrar(arbol, busqueda))
  let indiceAbierto = $state(false)

  let entrada = $state.raw<EntradaDetalle | null>(null)
  let cargandoEntrada = $state(false)
  let errorEntrada = $state('')

  const camino = $derived(entrada ? ancestros(entradas, entrada.id) : [])
  const hijos = $derived(id === null ? [] : (recorrer(arbol).find((n) => n.entrada.id === id)?.hijos ?? []))
  const orden = $derived(id === null ? { anterior: null, siguiente: null } : vecinos(arbol, id))
  const enlaceEditar = $derived(id === null ? '/manual/editar' : `/manual/editar/${id}`)

  const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'long', timeZone: 'America/Guatemala' })

  async function cargarIndice() {
    cargandoIndice = true
    errorIndice = ''
    try {
      const r = await fetchIndice()
      puedeEditar = r.puedeEditar
      // Quien edita ve también los borradores (marcados): si no, un tema con todo en borrador parece vacío.
      entradas = r.puedeEditar ? (await fetchIndice(true)).entradas : r.entradas
    } catch (e) {
      errorIndice = textoDeError(e)
    } finally {
      cargandoIndice = false
    }
  }

  let pedido = 0
  async function cargarEntrada(actual: number | null) {
    const n = ++pedido
    errorEntrada = ''
    if (actual === null) {
      entrada = null
      return
    }
    cargandoEntrada = true
    try {
      const r = await fetchEntrada(actual)
      if (n === pedido) entrada = r
    } catch (e) {
      if (n !== pedido) return
      entrada = null
      errorEntrada = e instanceof HttpError && e.status === 404 ? 'Esa entrada del manual no existe o todavía no está publicada.' : textoDeError(e)
    } finally {
      if (n === pedido) cargandoEntrada = false
    }
  }

  $effect(() => {
    const actual = id
    indiceAbierto = false
    void cargarEntrada(actual)
  })

  $effect(() => void cargarIndice())
</script>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if errorIndice}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{errorIndice}</p>
  {:else if borradores}
    <p class="rounded-md bg-ambar-suave px-3 py-2.5 text-sm text-tinta">
      {borradores === 1 ? 'Hay 1 entrada en borrador' : `Hay ${borradores} entradas en borrador`}. Usted las ve porque edita el manual; los demás, no. Se publican desde
      <a href={enlaceEditar} class="font-medium underline underline-offset-2">Editar el manual</a>.
    </p>
  {/if}

  <div class="grid gap-6 @3xl:grid-cols-[16rem_minmax(0,1fr)]">
    <aside class="flex flex-col gap-2 @3xl:sticky @3xl:top-4 @3xl:max-h-[calc(100dvh-6rem)] @3xl:self-start" aria-label="Índice">
      <label class="relative block">
        <span class="sr-only">Buscar en el manual</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" bind:value={busqueda} placeholder="Buscar en el manual" class="{control} pl-9" />
      </label>
      <button type="button" class="flex h-10 items-center gap-2 rounded-md border border-linea-2 px-3 text-sm text-tinta-2 @3xl:hidden" aria-expanded={indiceAbierto} onclick={() => (indiceAbierto = !indiceAbierto)}>
        <Icono nombre="toc" tam={18} /><span class="flex-1 text-left">{indiceAbierto ? 'Ocultar el índice' : 'Ver el índice'}</span>
        <Icono nombre={indiceAbierto ? 'expand-less' : 'expand-more'} tam={18} />
      </button>
      <div class="{indiceAbierto || busqueda.trim() ? 'block' : 'hidden'} min-h-0 overflow-y-auto @3xl:block">
        {#if cargandoIndice && !entradas.length}
          <div class="flex flex-col gap-2">{#each [1, 2, 3, 4] as k (k)}<div class="h-8 animate-pulse rounded-md bg-realce"></div>{/each}</div>
        {:else}
          <Indice {arbol} actual={id} {visibles} />
        {/if}
      </div>
      {#if puedeEditar}
        <a href={enlaceEditar} class="mt-2 hidden items-center gap-2 rounded-md px-3 py-2 text-sm text-tinta-2 hover:bg-realce hover:text-tinta @3xl:flex">
          <Icono nombre="edit-note" tam={18} />Editar el manual
        </a>
      {/if}
    </aside>

    <main class="flex min-w-0 flex-col gap-5">
      {#if cargandoEntrada}
        <div class="h-8 w-2/3 animate-pulse rounded-lg bg-realce"></div>
        <div class="h-72 animate-pulse rounded-lg bg-realce"></div>
      {:else if errorEntrada}
        <p class="rounded-md bg-ambar-suave p-3 text-sm text-tinta">{errorEntrada} <a href="/manual" class="font-medium underline underline-offset-2">Volver al manual</a></p>
      {:else if id === null}
        <header class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 class="text-2xl font-semibold tracking-tight">Manual de uso</h1>
            <p class="mt-1 text-tinta-2">Tutoriales con videos, imágenes y documentos, ordenados por tema.</p>
          </div>
          {#if puedeEditar}
            <a href={enlaceEditar} class="inline-flex h-9 items-center gap-1.5 rounded-md border border-linea-2 px-3 text-sm font-medium hover:border-tinta-3 @3xl:hidden"><Icono nombre="edit-note" tam={18} />Editar</a>
          {/if}
        </header>
        {#if arbol.length}
          <Tarjetas nodos={arbol} />
        {:else if !cargandoIndice}
          <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
            Todavía no hay nada publicado.
            {#if puedeEditar}Puede crear los temas y tutoriales en <a href="/manual/editar" class="font-medium text-jade underline underline-offset-2">Editar el manual</a>.{/if}
          </p>
        {/if}
      {:else if entrada}
        <article class="flex max-w-[72ch] flex-col gap-5">
          <nav aria-label="Ubicación" class="flex flex-wrap items-center gap-1 text-sm text-tinta-2">
            <a href="/manual" class="hover:text-tinta hover:underline">Manual</a>
            {#each camino as a (a.id)}
              <Icono nombre="chevron-right" tam={16} class="text-tinta-3" />
              <a href="/manual/{a.id}" class="hover:text-tinta hover:underline">{a.titulo}</a>
            {/each}
          </nav>

          <header class="flex items-start gap-3">
            <span class="grid size-11 shrink-0 place-items-center rounded-md bg-jade-suave text-jade"><Icono nombre={iconoDe(entrada)} /></span>
            <div class="min-w-0 flex-1">
              <h1 class="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
                {entrada.titulo}
                {#if !entrada.visible}<Pastilla etiqueta="Borrador" severidad="warn" />{/if}
              </h1>
              {#if entrada.resumen}<p class="mt-1 text-tinta-2">{entrada.resumen}</p>{/if}
            </div>
            {#if puedeEditar}
              <a href={enlaceEditar} class="grid size-10 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" title="Editar esta entrada" aria-label="Editar esta entrada"><Icono nombre="edit-outline" /></a>
            {/if}
          </header>

          {#if entrada.tipo === 'tutorial'}
            {#if entrada.bloques.length}
              <Bloques bloques={entrada.bloques} recursos={entrada.recursos} />
            {:else}
              <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Este tutorial todavía no tiene contenido.</p>
            {/if}

            {#if orden.anterior || orden.siguiente}
              <nav aria-label="Otros tutoriales" class="mt-2 grid gap-3 border-t border-linea pt-5 sm:grid-cols-2">
                {#if orden.anterior}
                  <a href="/manual/{orden.anterior.id}" class="flex flex-col gap-0.5 rounded-md border border-linea px-4 py-3 hover:border-tinta-3">
                    <span class="flex items-center gap-1 text-xs text-tinta-3"><Icono nombre="arrow-back" tam={14} />Anterior</span>
                    <span class="truncate font-medium">{orden.anterior.titulo}</span>
                  </a>
                {:else}<span class="hidden sm:block"></span>{/if}
                {#if orden.siguiente}
                  <a href="/manual/{orden.siguiente.id}" class="flex flex-col items-end gap-0.5 rounded-md border border-linea px-4 py-3 text-right hover:border-tinta-3">
                    <span class="flex items-center gap-1 text-xs text-tinta-3">Siguiente<Icono nombre="arrow-forward" tam={14} /></span>
                    <span class="max-w-full truncate font-medium">{orden.siguiente.titulo}</span>
                  </a>
                {/if}
              </nav>
            {/if}
          {:else if hijos.length}
            <Tarjetas nodos={hijos} />
          {:else}
            <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Este tema todavía no tiene contenido.</p>
          {/if}

          <p class="text-xs text-tinta-3">
            Actualizado el {FECHA.format(new Date(entrada.actualizadoEn))}{#if entrada.actualizadoPor}&nbsp;por {entrada.actualizadoPor}{/if}.
          </p>
        </article>
      {/if}
    </main>
  </div>
</div>
