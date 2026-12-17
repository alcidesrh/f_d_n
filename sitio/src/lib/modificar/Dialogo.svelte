<script lang="ts">
  /** Hoja para elegir un asiento: modal centrado en escritorio, desde abajo en el teléfono. */
  import { Dialog } from 'bits-ui'
  import type { Snippet } from 'svelte'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { abierto = $bindable(), titulo, children }: { abierto: boolean; titulo: string; children: Snippet } = $props()
  const lengua = usarIdioma()
</script>

<Dialog.Root bind:open={abierto}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-flota/40 backdrop-blur-sm" />
    <Dialog.Content
      class="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-papel shadow-2xl md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[min(48rem,calc(100vw-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl"
    >
      <div class="flex items-center justify-between gap-3 border-b border-linea px-5 py-4">
        <Dialog.Title class="text-lg font-bold text-flota">{titulo}</Dialog.Title>
        <Dialog.Close class="grid size-9 place-items-center rounded-full text-grava hover:bg-cielo" aria-label={lengua.t('comun.cerrar')}>
          <Icono nombre="cerrar" tam={20} />
        </Dialog.Close>
      </div>
      <div class="overflow-y-auto px-5 py-4">{@render children()}</div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
