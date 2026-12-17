<script lang="ts">
  /** Diálogo modal. En el teléfono sube desde abajo y ocupa el ancho. */
  import { Dialog } from 'bits-ui'
  import type { Snippet } from 'svelte'
  import Icono from './Icono.svelte'

  let {
    abierto = $bindable(false),
    titulo,
    descripcion,
    ancho = 'md',
    children,
    pie,
    cerrable = true,
  }: { abierto?: boolean; titulo: string; descripcion?: string; ancho?: 'sm' | 'md' | 'lg' | 'xl'; children: Snippet; pie?: Snippet; cerrable?: boolean } = $props()

  const anchos = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }
</script>

<Dialog.Root bind:open={abierto}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-40 bg-asfalto/45 backdrop-blur-[2px] data-[state=open]:animate-[aparecer_160ms_ease-out]" />
    <Dialog.Content
      interactOutsideBehavior={cerrable ? 'close' : 'ignore'}
      escapeKeydownBehavior={cerrable ? 'close' : 'ignore'}
      class="fixed z-50 flex max-h-[92dvh] w-full flex-col bg-papel text-tinta shadow-2xl outline-none
        inset-x-0 bottom-0 rounded-t-lg
        sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg {anchos[ancho]}
        data-[state=open]:animate-[subir_200ms_cubic-bezier(.2,.8,.2,1)]">
      <header class="flex items-start gap-3 border-b border-linea px-5 pt-4 pb-3">
        <div class="min-w-0 flex-1">
          <Dialog.Title class="text-lg font-semibold">{titulo}</Dialog.Title>
          {#if descripcion}<Dialog.Description class="mt-0.5 text-sm text-tinta-2">{descripcion}</Dialog.Description>{/if}
        </div>
        {#if cerrable}
          <Dialog.Close class="-mr-2 grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cerrar">
            <Icono nombre="close" />
          </Dialog.Close>
        {/if}
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {@render children()}
      </div>
      {#if pie}
        <footer class="flex flex-wrap items-center justify-end gap-2 border-t border-linea px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {@render pie()}
        </footer>
      {/if}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  @keyframes -global-aparecer {
    from { opacity: 0; }
  }
  @keyframes -global-subir {
    from { opacity: 0; transform: translate(var(--tw-translate-x, 0), calc(var(--tw-translate-y, 0) + 12px)); }
  }
</style>
