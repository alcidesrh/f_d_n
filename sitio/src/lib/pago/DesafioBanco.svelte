<script lang="ts">
  /**
   * Desafío 3-D Secure: la página del banco dentro de un iframe. Al terminar,
   * el banco vuelve a /api/publico/pagos/retorno (mismo origen), que avisa por
   * postMessage con lo que envió. Cerrar el diálogo cancela el pago.
   */
  import { Dialog } from 'bits-ui'
  import { onMount, tick } from 'svelte'
  import { esRetorno3ds } from '#lib/dominio/modelo.ts'
  import { enviarFormulario } from '#lib/dominio/tresDs.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    url,
    campos,
    ancho,
    alto,
    alTerminar,
  }: { url: string; campos: Record<string, string>; ancho: string; alto: string; alTerminar: (datos: Record<string, string> | null) => void } = $props()

  const lengua = usarIdioma()
  const nombre = `acs-${Date.now()}`

  onMount(() => {
    const alRecibir = (e: MessageEvent) => {
      if (e.origin === location.origin && esRetorno3ds(e.data)) alTerminar(e.data.datos)
    }
    window.addEventListener('message', alRecibir)
    void tick().then(() => enviarFormulario(url, campos, nombre))
    return () => window.removeEventListener('message', alRecibir)
  })
</script>

<Dialog.Root open onOpenChange={(abierto) => !abierto && alTerminar(null)}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-[110] bg-flota/50 backdrop-blur-sm" />
    <Dialog.Content class="fixed left-1/2 top-1/2 z-[120] flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[40rem] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-papel shadow-2xl">
      <div class="flex items-start gap-3 px-5 pb-2 pt-4">
        <div class="flex-1">
          <Dialog.Title class="font-bold text-flota">{lengua.t('pago.bancoTitulo')}</Dialog.Title>
          <Dialog.Description class="text-sm text-grava">{lengua.t('pago.bancoTexto')}</Dialog.Description>
        </div>
        <Dialog.Close class="btn-texto -m-1 p-1" aria-label={lengua.t('comun.cerrar')}><Icono nombre="cerrar" /></Dialog.Close>
      </div>
      <div class="flex justify-center overflow-auto px-0 pb-4 sm:px-4">
        <iframe name={nombre} title={lengua.t('pago.bancoMarco')} class="block max-w-full border-0 bg-white" style:width={ancho} style:height={alto === '100%' ? '70vh' : alto}></iframe>
      </div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
