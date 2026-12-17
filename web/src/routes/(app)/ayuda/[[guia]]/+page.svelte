<script lang="ts">
  /**
   * La ayuda: guías cortas por tema para quien viene del sistema anterior.
   * Cada quien ve solo las guías de lo que puede hacer. La guía abierta va en
   * la ruta (`/ayuda/otorgar-rol`) y, si se llega desde una pantalla, en
   * `?pantalla=` va su clave: entonces se muestran primero sus guías.
   */
  import { tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import AyudaTexto from '#lib/ayuda/AyudaTexto.svelte'
  import { GUIAS, TEMAS } from '#lib/dominio/ayuda/contenido/index.ts'
  import { agruparPorTema, coincide, deLaPantalla, veGuia } from '#lib/dominio/ayuda/reglas.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import { control } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'

  let busqueda = $state('')
  let tema = $state<string | null>(null)

  const abierta = $derived(page.params.guia || null)
  const pantalla = $derived(page.url.searchParams.get('pantalla'))

  const visibles = $derived(GUIAS.filter((g) => veGuia(g, acceso.datos)))
  /** Las guías que ve esta persona: las referencias entre guías solo llevan a estas. */
  const idsVisibles = $derived(new Set(visibles.map((g) => g.id)))
  const deEstaPantalla = $derived(pantalla ? visibles.filter((g) => deLaPantalla(g, [pantalla])) : [])
  const grupos = $derived(agruparPorTema(TEMAS, visibles))
  const secciones = $derived.by(() => {
    const base = deEstaPantalla.length ? deEstaPantalla : visibles
    return agruparPorTema(
      TEMAS.filter((t) => !tema || t.id === tema),
      base.filter((g) => coincide(g, busqueda)),
    )
  })

  function ir(guia: string | null, conPantalla = true) {
    const q = conPantalla && pantalla ? `?${new URLSearchParams({ pantalla })}` : ''
    void goto(`/ayuda${guia ? `/${guia}` : ''}${q}`, { replace: true, reset: false })
  }

  const alternar = (id: string) => ir(abierta === id ? null : id)

  /** Un enlace directo a una guía la abre y la trae a la vista. */
  $effect(() => {
    const id = abierta
    if (!id) return
    void tick().then(() => document.getElementById(`guia-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  })

  const destinoDe = (d: { name: string; params?: Record<string, string>; query?: Record<string, string> }) =>
    enlace(d.name, d.params ?? {}, d.query)
</script>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="grid gap-6 @3xl:grid-cols-[15rem_minmax(0,1fr)]">
    <aside class="flex flex-col gap-3 @3xl:sticky @3xl:top-4 @3xl:self-start" aria-label="Temas">
      <label class="relative block">
        <span class="sr-only">Buscar en la ayuda</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" bind:value={busqueda} placeholder="Contraseña, rol, estación…" class="{control} pl-9" />
      </label>

      <nav class="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 @3xl:mx-0 @3xl:flex-col @3xl:overflow-visible @3xl:px-0">
        {#each grupos as g (g.tema.id)}
          {@const activo = tema === g.tema.id}
          <button
            type="button"
            class="flex h-10 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm whitespace-nowrap transition-colors {activo ? 'bg-jade-suave font-medium text-jade' : 'text-tinta-2 hover:bg-realce'}"
            aria-pressed={activo}
            onclick={() => (tema = activo ? null : g.tema.id)}>
            <Icono nombre={g.tema.icono} tam={18} />
            <span class="min-w-0 flex-1 truncate text-left">{g.tema.titulo}</span>
            <span class="text-xs tabular-nums {activo ? 'text-jade' : 'text-tinta-3'}">{g.guias.length}</span>
          </button>
        {/each}
      </nav>

      <a href="/manual" class="hidden items-center gap-2 rounded-md border border-linea-2 px-3 py-2.5 text-sm text-tinta-2 hover:border-tinta-3 hover:text-tinta @3xl:flex">
        <Icono nombre="menu-book-outline" tam={18} />
        <span class="flex-1">Manual con videos</span>
      </a>
    </aside>

    <main class="flex min-w-0 flex-col gap-6">
      {#if pantalla}
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-realce px-3 py-2 text-sm text-tinta-2">
          <Icono nombre="info-outline" tam={18} />
          <span class="flex-1">
            {deEstaPantalla.length ? 'Estas son las guías de la pantalla donde estaba.' : 'Esa pantalla todavía no tiene guías; aquí están todas.'}
          </span>
          {#if deEstaPantalla.length}
            <button type="button" class="font-medium text-jade hover:underline" onclick={() => ir(abierta, false)}>Ver todas</button>
          {/if}
        </div>
      {/if}

      {#if !secciones.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
          {busqueda.trim() ? `Ninguna guía habla de «${busqueda.trim()}». Pruebe con otra palabra.` : 'No hay guías en este tema.'}
        </p>
      {/if}

      {#each secciones as s (s.tema.id)}
        <section class="flex flex-col gap-2" aria-labelledby="tema-{s.tema.id}">
          <h2 id="tema-{s.tema.id}" class="flex items-center gap-2 text-sm font-semibold text-tinta-2">
            <Icono nombre={s.tema.icono} tam={18} />{s.tema.titulo}
          </h2>

          <div class="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
            {#each s.guias as g (g.id)}
              {@const abiertaEsta = abierta === g.id}
              <article id="guia-{g.id}" class="relative scroll-mt-4">
                {#if abiertaEsta}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
                <button
                  type="button"
                  class="flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-realce/60"
                  aria-expanded={abiertaEsta}
                  aria-controls="cuerpo-{g.id}"
                  onclick={() => alternar(g.id)}>
                  <span class="min-w-0 flex-1">
                    <span class="block font-medium text-tinta">{g.titulo}</span>
                    <span class="mt-0.5 block text-sm text-tinta-2">{g.resumen}</span>
                    {#if g.para.length}
                      <span class="mt-2 flex flex-wrap gap-1">
                        {#each g.para as a (a.etiqueta)}<Pastilla etiqueta={a.etiqueta} severidad="info" />{/each}
                      </span>
                    {/if}
                  </span>
                  <Icono nombre={abiertaEsta ? 'expand-less' : 'expand-more'} class="mt-0.5 text-tinta-3" />
                </button>

                {#if abiertaEsta}
                  <div id="cuerpo-{g.id}" class="flex max-w-[68ch] flex-col gap-4 px-4 pt-1 pb-5 text-[0.9375rem] leading-relaxed text-tinta">
                    {#if g.antes}
                      <p class="flex gap-2.5 rounded-md bg-ambar-suave px-3 py-2.5 text-sm">
                        <Icono nombre="history" tam={18} class="mt-0.5 shrink-0 text-ambar" />
                        <span><span class="font-semibold">Antes: </span><AyudaTexto texto={g.antes} visibles={idsVisibles} /></span>
                      </p>
                    {/if}

                    {#if g.tabla}
                      <table class="w-full text-sm">
                        <thead>
                          <tr class="border-b border-linea text-left text-tinta-2">
                            <th scope="col" class="py-2 pr-4 font-medium">Sistema anterior</th>
                            <th scope="col" class="py-2 font-medium">Ahora</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-linea">
                          {#each g.tabla as f (f.antes)}
                            <tr class="align-top">
                              <td class="py-2 pr-4 text-tinta-2">{f.antes}</td>
                              <td class="py-2"><AyudaTexto texto={f.ahora} visibles={idsVisibles} /></td>
                            </tr>
                          {/each}
                        </tbody>
                      </table>
                    {/if}

                    {#if g.pasos}
                      <ol class="flex list-decimal flex-col gap-1.5 pl-5 marker:text-tinta-3 marker:tabular-nums">
                        {#each g.pasos as p (p)}<li class="pl-1"><AyudaTexto texto={p} visibles={idsVisibles} /></li>{/each}
                      </ol>
                    {/if}

                    {#if g.ejemplo}
                      <div class="flex flex-col gap-2 rounded-md border border-linea px-3.5 py-3">
                        <p class="flex gap-2 text-sm font-medium">
                          <Icono nombre="lightbulb-outline" tam={18} class="mt-0.5 shrink-0 text-tinta-2" />
                          <span>Por ejemplo: <AyudaTexto texto={g.ejemplo.caso} visibles={idsVisibles} /></span>
                        </p>
                        <ol class="flex list-decimal flex-col gap-1.5 pl-5 text-sm marker:text-tinta-3">
                          {#each g.ejemplo.pasos as p (p)}<li class="pl-1"><AyudaTexto texto={p} visibles={idsVisibles} /></li>{/each}
                        </ol>
                      </div>
                    {/if}

                    {#if g.ojo}
                      <ul class="flex flex-col gap-1.5 text-sm">
                        {#each g.ojo as o (o)}
                          <li class="flex gap-2"><Icono nombre="info-outline" tam={18} class="mt-0.5 shrink-0 text-ambar" /><span><AyudaTexto texto={o} visibles={idsVisibles} /></span></li>
                        {/each}
                      </ul>
                    {/if}

                    {#if g.abrir}
                      {@const href = destinoDe(g.abrir.destino)}
                      {#if href}
                        <a {href} class="inline-flex h-9 items-center gap-1.5 self-start rounded-md border border-linea-2 px-3 text-sm font-medium text-tinta hover:border-tinta-3">
                          {g.abrir.etiqueta}<Icono nombre="arrow-forward" tam={18} />
                        </a>
                      {/if}
                    {/if}
                  </div>
                {/if}
              </article>
            {/each}
          </div>
        </section>
      {/each}

      <a href="/manual" class="flex items-center gap-2 self-start text-sm text-tinta-2 hover:text-tinta @3xl:hidden">
        <Icono nombre="menu-book-outline" tam={18} />Manual con videos
      </a>
    </main>
  </div>
</div>
