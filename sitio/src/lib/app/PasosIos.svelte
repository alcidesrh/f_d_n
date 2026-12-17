<script lang="ts">
  /**
   * En iPhone y iPad la página se instala a mano desde «Compartir»: estos son
   * los pasos, con el mismo dibujo que tiene cada botón en Safari.
   */
  import { Dialog } from 'bits-ui'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import type { NombreIcono } from '#lib/ui/iconos.ts'
  import { instalacion } from './instalacion.svelte.ts'

  const lengua = usarIdioma()
  const pasos: { icono: NombreIcono; texto: string }[] = $derived([
    { icono: 'compartir-ios', texto: lengua.t('app.paso1') },
    { icono: 'agregar', texto: lengua.t('app.paso2') },
    { icono: 'bien', texto: lengua.t('app.paso3') },
  ])
</script>

<Dialog.Root bind:open={instalacion.pasos}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-flota/40 backdrop-blur-sm" />
    <Dialog.Content
      class="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-papel px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl outline-none md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[26rem] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:pb-5"
    >
      <div class="flex items-start justify-between gap-3">
        <Dialog.Title class="text-lg leading-snug font-bold text-flota">{lengua.t('app.tituloIos')}</Dialog.Title>
        <Dialog.Close class="-mt-1 grid size-9 shrink-0 place-items-center rounded-full text-grava hover:bg-cielo" aria-label={lengua.t('nav.cerrar')}>
          <Icono nombre="cerrar" tam={20} />
        </Dialog.Close>
      </div>
      <ol class="mt-5 flex flex-col gap-4">
        {#each pasos as p, i (p.icono)}
          <li class="flex items-center gap-4">
            <span class="grid size-11 shrink-0 place-items-center rounded-xl border border-linea text-flota" aria-hidden="true">
              <Icono nombre={p.icono} tam={24} />
            </span>
            <span class="text-[0.95rem] leading-snug"><span class="sr-only">{i + 1}. </span>{p.texto}</span>
          </li>
        {/each}
      </ol>
      <Dialog.Close class="btn btn-flota mt-6 w-full">{lengua.t('app.entendido')}</Dialog.Close>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
