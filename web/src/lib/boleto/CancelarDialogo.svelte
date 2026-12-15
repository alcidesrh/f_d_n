<script lang="ts">
  /**
   * El pasajero no viaja: el asiento queda libre, pero la venta, su factura y
   * su importe se conservan. No es una anulación. Motivo opcional, a la bitácora.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import type { BoletoACancelar } from '#lib/dominio/boleto/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { cancelarBoleto } from './api.ts'

  let { boleto, onlisto, oncerrar }: { boleto: BoletoACancelar; onlisto?: () => void; oncerrar: () => void } = $props()
  let motivo = $state('')
  let enviando = $state(false)
  let error = $state('')

  async function cancelar() {
    enviando = true
    error = ''
    try {
      await cancelarBoleto(boleto.id, motivo.trim())
      avisos.exito(`Boleto ${boleto.id} cancelado.`)
      onlisto?.()
      oncerrar()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo cancelar el boleto.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="El pasajero no viaja" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="rounded-md border border-linea px-3 py-2">
      <div class="flex items-baseline justify-between gap-2">
        <span><span class="letrero text-lg font-bold">{boleto.asiento}</span> <span class="text-tinta-2">boleto {boleto.id}</span></span>
        <span class="tabular-nums">{boleto.precio?.texto ?? '—'}</span>
      </div>
      <div class="text-sm text-tinta-3">
        {[boleto.sube && boleto.baja ? `${boleto.sube} → ${boleto.baja}` : null, boleto.fecha ? `${fecha(boleto.fecha)} ${hora(boleto.fecha)}` : null, boleto.clienteBoleto?.nombre ?? 'sin pasajero'].filter(Boolean).join(', ')}
      </div>
    </div>
    <p class="text-sm text-tinta-2">El asiento queda libre para venderse otra vez. La venta, su factura y su importe se conservan: no se devuelve dinero.</p>
    <label class="flex flex-col gap-1.5">
      <span class="text-sm font-medium text-tinta-2">Motivo, si lo hay</span>
      <textarea class="{control} h-auto py-2" rows="2" maxlength="200" bind:value={motivo} placeholder="P. ej. avisó que no viaja" disabled={enviando}></textarea>
    </label>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="peligro" ocupado={enviando} onclick={cancelar}>Liberar el asiento</Boton>
  {/snippet}
</Dialogo>
