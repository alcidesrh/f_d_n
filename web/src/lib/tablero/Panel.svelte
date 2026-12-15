<script lang="ts">
  /** Un panel del tablero: título, subtítulo, cómo se lee (en un globo) y el contenido. */
  import { Popover } from 'bits-ui'
  import type { Snippet } from 'svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let { titulo, subtitulo, ayuda, acciones, children, class: clase = '' }: { titulo: string; subtitulo?: string; ayuda?: string; acciones?: Snippet; children: Snippet; class?: string } = $props()
</script>

<section class="flex min-w-0 flex-col gap-4 {clase}" aria-label={titulo}>
  <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
    <div class="min-w-0">
      <h2 class="flex items-center gap-1.5 text-lg font-semibold">
        {titulo}
        {#if ayuda}
          <Popover.Root>
            <Popover.Trigger class="grid size-7 place-items-center rounded-full text-tinta-3 hover:bg-realce hover:text-tinta" aria-label="Cómo se lee: {titulo}">
              <Icono nombre="help-outline" tam={17} />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="bottom" align="start" sideOffset={6} collisionPadding={12} class="z-50 max-w-xs rounded-lg border border-linea bg-papel p-3 text-sm leading-relaxed font-normal text-tinta-2 shadow-xl">{ayuda}</Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        {/if}
      </h2>
      {#if subtitulo}<p class="text-sm text-tinta-3">{subtitulo}</p>{/if}
    </div>
    {@render acciones?.()}
  </header>
  {@render children()}
</section>
