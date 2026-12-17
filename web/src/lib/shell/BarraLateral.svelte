<script lang="ts">
  /**
   * Una barra lateral de pantalla ancha (el menú a la izquierda, la
   * administración a la derecha) con sus tres modos: con textos, solo íconos
   * (el texto sale al pasar sobre el ícono) u oculta. Arriba, el interruptor
   * con los modos a los que puede pasar; oculta, el que la trae de vuelta está
   * en la cabecera.
   *
   * Todo cambia sin saltos, al paso de `movimiento.ts`: el ancho de la barra
   * (y con él el contenido, que es flexible), los textos que se desvanecen o
   * aparecen, y la cabecera, que se reacomoda cuando la barra ya tiene el
   * ancho al que va: de textos a íconos primero se pliega y luego cambia; de
   * íconos a textos primero cambia y luego se despliega. Los íconos no se
   * mueven: están en el mismo sitio en los dos modos. Al ocultarse o volver,
   * el dibujo entero se desliza hacia su borde. Lo regula «Animaciones» de
   * Apariencia (como en el frontend anterior), no la preferencia del sistema.
   */
  import { untrack, type Snippet } from 'svelte'
  import { fade, fly } from 'svelte/transition'
  import { modosDesde, type ModoPanel } from '#lib/dominio/paneles/modos.ts'
  import type { NavMenu } from '#lib/estado/menus.svelte.ts'
  import type { paneles } from '#lib/estado/paneles.svelte.ts'
  import GlifoPanel from './GlifoPanel.svelte'
  import MenuSecciones from './MenuSecciones.svelte'
  import { duracionPanel, PASO_PANEL, reacomodar } from './movimiento.ts'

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
    /** La marca de arriba: recibe si está en «solo íconos» y si se ven los textos. Lo que lleve `data-flip` se desliza al reacomodarse. */
    marca?: Snippet<[boolean, boolean]>
    vacio?: Snippet
  } = $props()

  const izquierda = $derived(panel.lado === 'izquierda')
  /** Cómo se dibuja: oculta conserva el dibujo del modo anterior mientras se cierra. */
  const dibujo = $derived<ModoPanel>(panel.modo === 'cerrado' ? (panel.previo === 'mini' ? 'mini' : 'abierto') : panel.modo)
  /** Si se ven los textos: cambia en cuanto cambia el modo, y los textos se desvanecen o aparecen. */
  const etiquetas = $derived(dibujo === 'abierto')
  /**
   * La estructura de «solo íconos» (cabecera en columna, grupos como panel
   * al lado). Llega tarde al plegarse: cuando la barra ya tiene su ancho.
   */
  let compacto = $state(untrack(() => dibujo === 'mini'))
  let barra = $state<HTMLElement>()
  let espera: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    const mini = dibujo === 'mini'
    // Desde oculta no hay nada que ver mientras cambia: se cambia sin más.
    const aCiegas = untrack(() => panel.modo === 'cerrado' || panel.previo === 'cerrado')
    untrack(() => {
      clearTimeout(espera)
      if (mini === compacto) return
      if (aCiegas || !barra) compacto = mini
      else if (mini) espera = setTimeout(() => barra && void reacomodar(barra, () => (compacto = true)), duracionPanel(PASO_PANEL))
      else void reacomodar(barra, () => (compacto = false))
    })
  })
  $effect(() => () => clearTimeout(espera))

  const ANCHO: Record<ModoPanel, string> = { abierto: 'w-60', mini: 'w-14', cerrado: 'w-0' }
  /**
   * El ancho mínimo del dibujo. Entre textos e íconos sigue a la barra; al
   * ocultarse o volver conserva el suyo y la barra lo recorta, así que se
   * desliza en lugar de encogerse.
   */
  const MINIMO: Record<ModoPanel, string> = { abierto: 'min-w-60', mini: 'min-w-14', cerrado: 'min-w-0' }
  const minimo = $derived(MINIMO[panel.modo === 'cerrado' ? dibujo : panel.modo])
  /** La izquierda se desliza hacia su borde al ocultarse: el dibujo se ancla a la derecha. */
  const deslizar = $derived(izquierda && (panel.modo === 'cerrado' || panel.previo === 'cerrado'))

  const TEXTOS: Record<ModoPanel, string> = { abierto: 'Con textos', mini: 'Solo íconos', cerrado: 'Ocultar' }
  /**
   * Las vistas del interruptor. Con textos: las tres, marcada la actual (la
   * ventana más ancha junto al contenido). Solo íconos: a las que puede pasar.
   */
  const vistas = $derived.by(() => {
    if (panel.modo === 'cerrado') return []
    if (panel.modo === 'mini') return modosDesde({ modo: 'mini', previo: panel.previo })
    const tres: ModoPanel[] = ['cerrado', 'mini', 'abierto']
    return izquierda ? tres : [...tres].reverse()
  })

  // El texto de un ícono en «solo íconos», fuera de la barra para que no lo recorte el desplazamiento.
  let texto = $state<{ texto: string; y: number; x: number } | null>(null)
  function mostrarTexto(el: HTMLElement, t: string) {
    const r = el.getBoundingClientRect()
    texto = { texto: t, y: r.top + r.height / 2, x: izquierda ? r.right + 10 : innerWidth - r.left + 10 }
  }
  const ocultarTexto = () => (texto = null)
  $effect(() => {
    if (!compacto || etiquetas) texto = null
  })
</script>

<aside
  bind:this={barra}
  class="movimiento-panel sticky top-14 hidden h-[calc(100dvh-3.5rem)] flex-none overflow-hidden bg-barras transition-[width] mov-300 ease-panel lg:flex {deslizar ? 'justify-end' : ''} {ANCHO[panel.modo]} {panel.modo === 'cerrado' ? '' : izquierda ? 'border-r border-linea' : 'border-l border-linea'}"
  aria-label={titulo}
  inert={panel.modo === 'cerrado'}>
  <div class="flex h-full w-full flex-none flex-col {minimo}">
    <div class="flex flex-none {compacto ? 'flex-col items-center gap-1 py-2.5' : `relative h-14 items-center ${izquierda ? 'pr-2' : 'flex-row-reverse pl-2'}`}">
      {#if marca}
        <div class={compacto ? '' : 'min-w-0 flex-1'}>{@render marca(compacto, etiquetas)}</div>
      {:else if !compacto}<span class="flex-1"></span>{/if}
      <div
        data-aparece
        class="flex gap-0.5 transition-opacity mov-150 {compacto ? 'flex-col' : 'flex-none'} {!compacto && !etiquetas ? 'opacity-0' : ''}"
        role="radiogroup"
        aria-label="Cómo ver {nombre}">
        {#each vistas as m (m)}
          {@const actual = m === panel.modo}
          <button
            type="button"
            role="radio"
            aria-checked={actual}
            class="grid size-8 place-items-center rounded-md {actual ? 'cursor-default bg-jade-suave text-jade' : 'text-tinta-3 hover:bg-realce hover:text-tinta'}"
            title="{TEXTOS[m]}{m === 'cerrado' ? ` ${nombre}` : ''}"
            aria-label="{TEXTOS[m]}{m === 'cerrado' ? ` ${nombre}` : ''}"
            onclick={() => !actual && panel.cambiar(m)}>
            <GlifoPanel modo={m} lado={panel.lado} />
          </button>
        {/each}
      </div>
    </div>
    {#if compacto}<div class="mx-3 border-t border-linea" transition:fade={{ duration: duracionPanel(150) }}></div>{/if}
    <nav class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pb-4" aria-label={nombre}>
      <div data-flip="menu" class={compacto ? 'pt-2' : ''}>
        {#if menus.length}
          <MenuSecciones {menus} bind:seccion={panel.seccion} {compacto} {etiquetas} lado={panel.lado} {mostrarTexto} {ocultarTexto} />
        {:else if !compacto}
          <div class="transition-opacity mov-150 {etiquetas ? '' : 'opacity-0'}">{@render vacio?.()}</div>
        {/if}
      </div>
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
      in:fly={{ x: izquierda ? -6 : 6, duration: duracionPanel(140) }}
      out:fade={{ duration: duracionPanel(90) }}
      aria-hidden="true">
      {texto.texto}
    </div>
  {/key}
{/if}
