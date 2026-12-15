<script lang="ts">
  /**
   * El pasajero sí viaja: el boleto cancelado vuelve a emitido y ocupa otra
   * vez su asiento. El backend lo rechaza si el asiento se vendió o se apartó.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { revertirBoleto } from './api.ts'
  import Resumen from './Resumen.svelte'

  let { boleto, onlisto, oncerrar }: { boleto: BoletoFila; onlisto: () => void; oncerrar: () => void } = $props()
  let enviando = $state(false)
  let error = $state('')

  async function revertir() {
    enviando = true
    error = ''
    try {
      await revertirBoleto(boleto.id)
      avisos.exito(`Boleto ${boleto.id} emitido otra vez.`)
      onlisto()
      oncerrar()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo revertir el boleto.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="El pasajero sí viaja" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <Resumen {boleto} />
    <p class="text-sm text-tinta-2">El boleto vuelve a quedar emitido y ocupa otra vez el asiento {boleto.asiento}, si nadie lo compró o lo apartó mientras estuvo libre.</p>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" icono="undo" ocupado={enviando} onclick={revertir}>Revertir la cancelación</Boton>
  {/snippet}
</Dialogo>
