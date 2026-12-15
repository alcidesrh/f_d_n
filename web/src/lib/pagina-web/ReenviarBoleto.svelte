<script lang="ts">
  /** Reenviar el boleto de una compra en línea (todos sus viajes en un correo), por defecto al comprador. */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { reenviarBoleto } from './api.ts'

  let { compra, oncerrar }: { compra: CompraWeb; oncerrar: () => void } = $props()

  let correo = $state(untrack(() => compra.comprador.email ?? ''))
  let enviando = $state(false)
  let error = $state('')

  async function enviar(e?: Event) {
    e?.preventDefault()
    if (!correo.trim()) return
    enviando = true
    error = ''
    try {
      const r = await reenviarBoleto(compra.id, correo.trim())
      avisos.exito(`El boleto se enviará a ${r.resultado}`)
      oncerrar()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Reenviar el boleto" descripcion="Va el PDF con los boletos y los datos de la factura de {compra.ventas.length > 1 ? 'la ida y el regreso' : 'la compra'}." ancho="sm" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <form id="reenviar-boleto" class="flex flex-col gap-3" onsubmit={enviar}>
    <Campo etiqueta="Correo" para="rb-correo">
      <input id="rb-correo" type="email" inputmode="email" autocomplete="email" class={control} bind:value={correo} required placeholder="cliente@correo.com" disabled={enviando} />
    </Campo>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="reenviar-boleto" icono="send-outline" ocupado={enviando} disabled={!correo.trim()}>Enviar</Boton>
  {/snippet}
</Dialogo>
