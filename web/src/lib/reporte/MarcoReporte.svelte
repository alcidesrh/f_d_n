<script lang="ts">
  /**
   * La forma común de los reportes: los parámetros, la vista previa con lo
   * que traerá el archivo y los botones para generarlo. En pantallas anchas
   * la vista previa va a la derecha; en las angostas, entre los parámetros y
   * los botones, para verla antes de generar.
   */
  import type { Snippet } from 'svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    titulo,
    descripcion,
    problema = null,
    cargando = false,
    error = null,
    listo,
    vacio = 'Completa los parámetros para ver cuánto traerá el reporte.',
    onreintentar,
    children,
    resumen,
    acciones,
    nota = 'El PDF se abre en una pestaña nueva.',
  }: {
    titulo: string
    descripcion: string
    /** Primer problema de los parámetros. */
    problema?: string | null
    cargando?: boolean
    error?: string | null
    /** Hay cifras para mostrar. */
    listo: boolean
    vacio?: string
    onreintentar?: () => void
    children: Snippet
    resumen?: Snippet
    acciones: Snippet
    nota?: string | null
  } = $props()
</script>

<svelte:head><title>{titulo} · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="max-w-prose">
    <h1 class="letrero text-3xl font-bold text-balance">{titulo}</h1>
    <p class="mt-1 text-sm text-tinta-2">{descripcion}</p>
  </header>

  <div class="grid grid-cols-1 gap-4 [grid-template-areas:'p'_'v'_'a'] @4xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] @4xl:gap-x-6 @4xl:[grid-template-areas:'p_v'_'a_v']">
    <section class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-4 [grid-area:p] @xl:p-5" aria-label="Parámetros del reporte">
      {@render children()}
      {#if problema}
        <p class="flex items-start gap-2 rounded-md bg-ambar-suave px-3 py-2 text-sm text-tinta" role="status">
          <Icono nombre="info-outline" tam={18} class="mt-px shrink-0 text-ambar" />{problema}
        </p>
      {/if}
    </section>

    <aside class="flex min-w-0 flex-col gap-4 [grid-area:v] @4xl:sticky @4xl:top-4 @4xl:self-start" aria-labelledby="vista-previa" aria-busy={cargando}>
      <div class="relative overflow-hidden rounded-lg border border-linea bg-papel">
        {#if cargando}<div class="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-jade"></div>{/if}
        <div class="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
          <h2 id="vista-previa" class="font-semibold">Vista previa</h2>
          {#if cargando}<span class="text-xs text-tinta-3">Consultando…</span>{/if}
        </div>
        <div class="@container p-4" aria-live="polite">
          {#if error}
            <div class="flex flex-col items-start gap-2">
              <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
              {#if onreintentar}<Boton variante="quieto" tam="sm" icono="refresh" onclick={onreintentar}>Volver a consultar</Boton>{/if}
            </div>
          {:else if listo && resumen}
            {@render resumen()}
          {:else if cargando}
            <div class="flex flex-col gap-3">
              <div class="h-12 w-2/3 animate-pulse rounded bg-realce"></div>
              {#each { length: 3 } as _, i (i)}<div class="h-5 animate-pulse rounded bg-realce"></div>{/each}
            </div>
          {:else}
            <p class="text-sm text-tinta-2">{vacio}</p>
          {/if}
        </div>
      </div>
    </aside>

    <div class="flex flex-wrap items-center justify-end gap-2 [grid-area:a] @4xl:self-start">
      {#if nota}<span class="mr-auto text-xs text-tinta-3">{nota}</span>{/if}
      {@render acciones()}
    </div>
  </div>
</div>
