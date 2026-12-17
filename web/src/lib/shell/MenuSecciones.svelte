<script lang="ts">
  /**
   * Los menús de una barra lateral. Con más de uno, cada menú es una sección
   * en acordeón: entran cerradas (salvo la de la pantalla actual), abrir una
   * cierra la otra, y la abierta pasa al rótulo pequeño sobre sus opciones.
   * La sección abierta la guarda quien llama (`seccion`), para que no se
   * pierda al pasar de modo. En «solo íconos» la cabecera de cada sección
   * es un + o un −, en el mismo botón: el texto se desvanece (`etiquetas`).
   * Como en el frontend anterior, las cabeceras van en mayúsculas, con filas
   * altas y una línea entre secciones; la abierta lleva un fondo más tenue que
   * el de la opción elegida, para distinguir al padre del hijo.
   */
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { slide } from 'svelte/transition'
  import { alternar } from '#lib/dominio/paneles/modos.ts'
  import type { NavMenu } from '#lib/estado/menus.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { contieneDestino, destinoActivo } from './arbol.ts'
  import { duracionPanel } from './movimiento.ts'
  import NavArbol from './NavArbol.svelte'

  let {
    menus,
    seccion = $bindable(null),
    compacto = false,
    etiquetas = true,
    lado = 'izquierda',
    alNavegar,
    mostrarTexto,
    ocultarTexto,
  }: {
    menus: NavMenu[]
    seccion?: number | null
    compacto?: boolean
    /** Si se ven los textos; al pasar a «solo íconos» se apagan antes de que cambie la estructura. */
    etiquetas?: boolean
    lado?: 'izquierda' | 'derecha'
    alNavegar?: () => void
    mostrarTexto?: (el: HTMLElement, texto: string) => void
    ocultarTexto?: () => void
  } = $props()

  // Una sola opción marcada entre todas las secciones: la más precisa para la ruta.
  const activo = $derived(destinoActivo(menus.flatMap((m) => m.items), page.url.pathname))

  // La primera vez que llegan los menús, abre la sección de la pantalla actual.
  let revisado = false
  $effect(() => {
    if (revisado || !menus.length) return
    revisado = true
    untrack(() => {
      if (seccion === null) seccion = menus.find((m) => contieneDestino(m.items, activo))?.id ?? null
    })
  })

  const pista = (texto: string) =>
    compacto && mostrarTexto
      ? {
          onpointerenter: (e: PointerEvent) => mostrarTexto(e.currentTarget as HTMLElement, texto),
          onpointerleave: () => ocultarTexto?.(),
          onfocus: (e: FocusEvent) => mostrarTexto(e.currentTarget as HTMLElement, texto),
          onblur: () => ocultarTexto?.(),
        }
      : {}
</script>

{#if menus.length === 1}
  <NavArbol items={menus[0]!.items} {compacto} {etiquetas} {lado} {activo} {alNavegar} {mostrarTexto} {ocultarTexto} />
{:else}
  <div class="flex flex-col">
    {#each menus as menu (menu.id)}
      {@const abierta = seccion === menu.id}
      {@const titular = abierta && etiquetas}
      <section aria-label={menu.nombre} class="-mx-2 border-b border-linea px-2 py-2 last:border-b-0">
        <button
          type="button"
          class="group relative flex w-full items-center gap-2.5 rounded-md px-2.5 text-left font-semibold tracking-wider uppercase transition-all mov-200 ease-out {abierta
            ? 'bg-jade-suave/45'
            : 'hover:bg-realce'} {titular
            ? 'mb-1 h-9 text-[0.6875rem] text-tinta-2 hover:text-tinta'
            : 'h-12 text-[0.8125rem] text-tinta hover:text-tinta'}"
          aria-expanded={abierta}
          aria-label={compacto ? menu.nombre : undefined}
          onclick={() => (seccion = alternar(seccion, menu.id))}
          {...pista(menu.nombre)}>
          <Icono
            nombre={abierta ? 'remove' : 'add'}
            tam={16}
            class="absolute left-3 text-tinta-3 transition-opacity mov-200 {etiquetas ? 'opacity-0' : ''}" />
          <span class="flex-1 truncate transition-opacity mov-200 {etiquetas ? '' : 'opacity-0'}">{menu.nombre}</span>
          <Icono
            nombre="chevron-right"
            tam={titular ? 16 : 18}
            class="text-tinta-3 transition-[rotate,opacity] mov-200 {!etiquetas ? 'opacity-0' : abierta ? 'rotate-90 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100' : ''}" />
        </button>
        {#if abierta}
          <div transition:slide={{ duration: duracionPanel(220) }}>
            <NavArbol items={menu.items} {compacto} {etiquetas} {lado} {activo} {alNavegar} {mostrarTexto} {ocultarTexto} />
          </div>
        {/if}
      </section>
    {/each}
  </div>
{/if}
