<script lang="ts">
  /** Un menú del backend como árbol: los grupos se abren, las hojas navegan. La activa lleva la marca jade. */
  import { page } from '$app/state'
  import { destinoDeItem, type NavItem } from '#lib/estado/menus.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import NavArbol from './NavArbol.svelte'

  let { items, nivel = 0, alNavegar }: { items: NavItem[]; nivel?: number; alNavegar?: () => void } = $props()

  const activo = (href: string | null) => {
    if (!href) return false
    const camino = href.split('?')[0]
    return camino === '/' ? page.url.pathname === '/' : page.url.pathname === camino || page.url.pathname.startsWith(`${camino}/`)
  }

  const contiene = (item: NavItem): boolean => item.children.some((h) => activo(destinoDeItem(h)) || contiene(h))
  let abiertos = $state<Record<number, boolean>>({})
</script>

<ul class="flex flex-col gap-px" role={nivel === 0 ? 'list' : 'group'}>
  {#each items as item (item.id)}
    {@const href = destinoDeItem(item)}
    {@const grupo = item.children.length > 0 && !href}
    <li>
      {#if grupo}
        {@const abierto = abiertos[item.id] ?? contiene(item)}
        <button
          class="group flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-tinta-2 hover:bg-realce hover:text-tinta"
          style:padding-left="{0.625 + nivel * 0.75}rem"
          aria-expanded={abierto}
          onclick={() => (abiertos[item.id] = !abierto)}>
          {#if item.icon}<Icono nombre={item.icon} tam={19} />{:else}<span class="size-[19px]"></span>{/if}
          <span class="flex-1 truncate">{item.label}</span>
          <Icono nombre="chevron-right" tam={18} class="text-tinta-3 transition-transform {abierto ? 'rotate-90' : ''}" />
        </button>
        {#if abierto}
          <NavArbol items={item.children} nivel={nivel + 1} {alNavegar} />
        {/if}
      {:else if href}
        {@const actual = activo(href)}
        <a
          {href}
          onclick={alNavegar}
          aria-current={actual ? 'page' : undefined}
          class="relative flex h-9 items-center gap-2.5 rounded-md px-2.5 {actual ? 'bg-jade-suave font-medium text-tinta' : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
          style:padding-left="{0.625 + nivel * 0.75}rem">
          {#if actual}<span class="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-jade"></span>{/if}
          {#if item.icon}<Icono nombre={item.icon} tam={19} class={actual ? 'text-jade' : ''} />{:else}<span class="size-[19px]"></span>{/if}
          <span class="truncate">{item.label}</span>
        </a>
      {:else}
        <span class="flex h-9 items-center gap-2.5 px-2.5 text-tinta-3" style:padding-left="{0.625 + nivel * 0.75}rem" title="Esta opción del menú necesita datos que el menú no guarda.">
          {#if item.icon}<Icono nombre={item.icon} tam={19} />{/if}
          <span class="truncate">{item.label}</span>
        </span>
      {/if}
    </li>
  {/each}
</ul>
