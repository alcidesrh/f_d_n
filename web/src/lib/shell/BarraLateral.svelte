<script lang="ts">
  /**
   * Una barra lateral de pantalla ancha (el menú a la izquierda, la
   * administración a la derecha) con sus tres modos: con textos, solo íconos
   * (el texto sale al pasar sobre el ícono) u oculta. Arriba, el interruptor
   * con los modos a los que puede pasar; oculta, el que la trae de vuelta está
   * en la cabecera. El ancho cambia con una transición.
   */
  import type { Snippet } from 'svelte'
  import { fly } from 'svelte/transition'
  import { modosDesde, type ModoPanel } from '#lib/dominio/paneles/modos.ts'
  import type { NavMenu } from '#lib/estado/menus.svelte.ts'
  import type { paneles } from '#lib/estado/paneles.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { duracion } from './arbol.ts'
  import MenuSecciones from './MenuSecciones.svelte'

  let {
    panel,
    menus,
    titulo,
    nombre,
    marca,
    vacio,
  }: {
    panel: (typeof paneles)['izquierda']
    menus: NavMenu[]
    /** El nombre de la barra: «Menú principal», «Administración». */
    titulo: string
    /** Para lectores de pantalla y los botones: «el menú», «la administración». */
    nombre: string
    marca?: Snippet<[boolean]>
    vacio?: Snippet
  } = $props()

  const izquierda = $derived(panel.lado === 'izquierda')
  /** Cómo se dibuja: oculta conserva el dibujo del modo anterior mientras se cierra. */
  const dibujo = $derived<ModoPanel>(panel.modo === 'cerrado' ? (panel.previo === 'mini' ? 'mini' : 'abierto') : panel.modo)
  const compacto = $derived(dibujo === 'mini')
  const ANCHO: Record<ModoPanel, string> = { abierto: 'w-60', mini: 'w-14', cerrado: 'w-0' }

  const BOTONES: Record<ModoPanel, { texto: string; icono: (izq: boolean) => string }> = {
    abierto: { texto: 'Con textos', icono: (i) => (i ? 'left-panel-open' : 'right-panel-open') },
    mini: { texto: 'Solo íconos', icono: (i) => (i ? 'left-panel-close' : 'right-panel-close') },
    cerrado: { texto: 'Ocultar', icono: (i) => (i ? 'keyboard-double-arrow-left' : 'keyboard-double-arrow-right') },
  }
  const opciones = $derived(panel.modo === 'cerrado' ? [] : modosDesde({ modo: panel.modo, previo: panel.previo }))

  // El texto de un ícono en «solo íconos», fuera de la barra para que no lo recorte el desplazamiento.
  let texto = $state<{ texto: string; y: number; x: number } | null>(null)
  function mostrarTexto(el: HTMLElement, t: string) {
    const r = el.getBoundingClientRect()
    texto = { texto: t, y: r.top + r.height / 2, x: izquierda ? r.right + 10 : innerWidth - r.left + 10 }
  }
  const ocultarTexto = () => (texto = null)
  $effect(() => {
    if (!compacto) texto = null
  })
</script>

<aside
  class="sticky top-0 hidden h-dvh flex-none overflow-hidden bg-papel transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block {ANCHO[panel.modo]} {panel.modo === 'cerrado' ? '' : izquierda ? 'border-r border-linea' : 'border-l border-linea'}"
  aria-label={titulo}
  inert={panel.modo === 'cerrado'}>
  <div class="flex h-full flex-col {ANCHO[dibujo]}">
    <div class="flex flex-none {compacto ? 'flex-col items-center gap-1 py-2.5' : `h-14 items-center gap-1 ${izquierda ? 'pr-2' : 'flex-row-reverse pl-2'}`}">
      {#if marca}{@render marca(compacto)}{:else if !compacto}<span class="flex-1"></span>{/if}
      <div class="flex {compacto ? 'flex-col' : ''} gap-0.5" role="group" aria-label="Cómo ver {nombre}">
        {#each opciones as m (m)}
          <button
            type="button"
            class="grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-realce hover:text-tinta"
            title="{BOTONES[m].texto}{m === 'cerrado' ? ` ${nombre}` : ''}"
            aria-label="{BOTONES[m].texto}{m === 'cerrado' ? ` ${nombre}` : ''}"
            onclick={() => panel.cambiar(m)}>
            <Icono nombre={BOTONES[m].icono(izquierda)} tam={18} />
          </button>
        {/each}
      </div>
    </div>
    {#if compacto}<div class="mx-3 border-t border-linea"></div>{/if}
    <nav class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto {compacto ? 'px-1.5 py-2' : 'px-2 pb-4'}" aria-label={nombre}>
      {#if menus.length}
        <MenuSecciones {menus} bind:seccion={panel.seccion} {compacto} lado={panel.lado} {mostrarTexto} {ocultarTexto} />
      {:else if !compacto}
        {@render vacio?.()}
      {/if}
    </nav>
  </div>
</aside>

{#if texto}
  {#key texto.texto}
    <div
      class="pointer-events-none fixed z-50 -translate-y-1/2 rounded-md bg-asfalto px-2.5 py-1 text-sm whitespace-nowrap text-papel shadow-lg"
      style:top="{texto.y}px"
      style:left={izquierda ? `${texto.x}px` : undefined}
      style:right={izquierda ? undefined : `${texto.x}px`}
      in:fly={{ x: izquierda ? -6 : 6, duration: duracion(140) }}
      aria-hidden="true">
      {texto.texto}
    </div>
  {/key}
{/if}
