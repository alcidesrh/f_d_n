<script lang="ts">
  /**
   * Botones. `principal` (jade) es la acción que termina la tarea: una por
   * pantalla. `normal` para lo demás, `quieto` para acciones de fila y
   * `peligro` para lo que no se deshace.
   */
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icono from './Icono.svelte'

  type Props = HTMLButtonAttributes & {
    variante?: 'principal' | 'normal' | 'quieto' | 'peligro'
    tam?: 'sm' | 'md' | 'lg'
    icono?: string
    ocupado?: boolean
    href?: string
    children?: Snippet
  }

  let { variante = 'normal', tam = 'md', icono, ocupado = false, href, children, class: clase = '', disabled, ...resto }: Props = $props()

  const clases = $derived(
    [
      'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none transition-[background-color,box-shadow,color] duration-150',
      'disabled:opacity-45 disabled:pointer-events-none',
      tam === 'sm' ? 'h-8 px-2.5 text-sm' : tam === 'lg' ? 'h-12 px-5 text-lg' : 'h-10 px-3.5',
      variante === 'principal' && 'bg-jade text-sobre-jade hover:brightness-110 active:brightness-95 shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)]',
      variante === 'normal' && 'bg-papel text-tinta border border-linea-2 hover:bg-realce',
      variante === 'quieto' && 'text-tinta-2 hover:bg-realce hover:text-tinta',
      variante === 'peligro' && 'bg-rojo text-white hover:brightness-110',
      clase,
    ]
      .filter(Boolean)
      .join(' '),
  )
</script>

{#if href}
  <a {href} class={clases}>
    {#if icono}<Icono nombre={icono} tam={tam === 'lg' ? 22 : 18} />{/if}
    {@render children?.()}
  </a>
{:else}
  <button type="button" class={clases} disabled={disabled || ocupado} aria-busy={ocupado} {...resto}>
    {#if ocupado}
      <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
    {:else if icono}
      <Icono nombre={icono} tam={tam === 'lg' ? 22 : 18} />
    {/if}
    {@render children?.()}
  </button>
{/if}
