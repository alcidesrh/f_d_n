<script lang="ts">
  /** Manda el PDF de la venta (todos sus boletos y la factura) a un correo; por defecto, el del pasajero o el del cliente. */
  import { textoDeError } from '#lib/api/http.ts'
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { enviarBoletoPorCorreo } from './api.ts'

  let { boleto, oncerrar }: { boleto: BoletoFila; oncerrar: () => void } = $props()
  let correo = $state('')
  let enviando = $state(false)
  let error = $state('')
  $effect.pre(() => {
    correo = boleto.clienteBoleto?.email || boleto.clienteDocumento?.email || ''
  })

  async function enviar(ev?: Event) {
    ev?.preventDefault()
    if (!correo.trim()) return
    enviando = true
    error = ''
    try {
      const r = await enviarBoletoPorCorreo(boleto.id, correo.trim())
      avisos.exito(`El boleto se enviará a ${r.correo}.`)
      oncerrar()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo enviar el correo.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Enviar el boleto por correo" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <form class="flex flex-col gap-4" onsubmit={enviar}>
    <p class="text-sm text-tinta-2">Va el PDF de la venta {boleto.ventaId}, con sus boletos y los datos de la factura.</p>
    <label class="flex flex-col gap-1.5">
      <span class="text-sm font-medium text-tinta-2">Correo</span>
      <input class={control} type="email" inputmode="email" autocomplete="email" required placeholder="cliente@correo.com" bind:value={correo} disabled={enviando} />
    </label>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" icono="send-outline" ocupado={enviando} disabled={!correo.trim()} onclick={() => enviar()}>Enviar</Boton>
  {/snippet}
</Dialogo>
