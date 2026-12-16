<script lang="ts">
  /**
   * Los menús de una barra lateral. Con más de uno, cada menú es una sección
   * en acordeón: entran cerradas (salvo la de la pantalla actual), abrir una
   * cierra la otra, y la abierta pasa al rótulo pequeño sobre sus opciones.
   * La sección abierta la guarda quien llama (`seccion`), para que no se
   * pierda al pasar de modo.
   */
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { slide } from 'svelte/transition'
  import { alternar } from '#lib/dominio/paneles/modos.ts'
  import type { NavMenu } from '#lib/estado/menus.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { contieneActivo, duracion } from './arbol.ts'
  import NavArbol from './NavArbol.svelte'

  let {
    menus,
    seccion = $bindable(null),
    compacto = false,
    lado = 'izquierda',
    alNavegar,
    mostrarTexto,
    ocultarTexto,
  }: {
    menus: NavMenu[]
    seccion?: number | null
    compacto?: boolean
    lado?: 'izquierda' | 'derecha'
    alNavegar?: () => void
    mostrarTexto?: (el: HTMLElement, texto: string) => void
    ocultarTexto?: () => void
  } = $props()

  // La primera vez que llegan los menús, abre la sección de la pantalla actual.
  let revisado = false
  $effect(() => {
    if (revisado || !menus.length) return
    revisado = true
    untrack(() => {
      if (seccion === null) seccion = menus.find((m) => contieneActivo(m.items, page.url.pathname))?.id ?? null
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
  <NavArbol items={menus[0]!.items} {compacto} {lado} {alNavegar} {mostrarTexto} {ocultarTexto} />
{:else}
  <div class="flex flex-col gap-px">
    {#each menus as menu (menu.id)}
      {@const abierta = seccion === menu.id}
      <section aria-label={menu.nombre}>
        {#if compacto}
          <button
            type="button"
            class="mt-1 flex h-8 w-full items-center justify-center rounded-md text-tinta-3 hover:bg-realce hover:text-tinta {abierta ? 'text-tinta-2' : ''}"
            aria-expanded={abierta}
            aria-label={menu.nombre}
            onclick={() => (seccion = alternar(seccion, menu.id))}
            {...pista(menu.nombre)}>
            <Icono nombre={abierta ? 'remove' : 'add'} tam={16} />
          </button>
        {:else}
          <button
            type="button"
            class="group flex w-full items-center gap-2.5 rounded-md px-2.5 text-left transition-all duration-200 ease-out motion-reduce:transition-none {abierta
              ? 'pt-4 pb-1 text-xs font-medium text-tinta-3 hover:text-tinta-2'
              : 'py-2 text-sm text-tinta-2 hover:bg-realce hover:text-tinta'}"
            aria-expanded={abierta}
            onclick={() => (seccion = alternar(seccion, menu.id))}>
            <span class="flex-1 truncate">{menu.nombre}</span>
            <Icono
              nombre="chevron-right"
              tam={abierta ? 16 : 18}
              class="text-tinta-3 transition-transform duration-200 motion-reduce:transition-none {abierta ? 'rotate-90 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100' : ''}" />
          </button>
        {/if}
        {#if abierta}
          <div transition:slide={{ duration: duracion(220) }}>
            <NavArbol items={menu.items} {compacto} {lado} {alNavegar} {mostrarTexto} {ocultarTexto} />
          </div>
        {/if}
      </section>
    {/each}
  </div>
{/if}
