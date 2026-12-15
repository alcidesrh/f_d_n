<script lang="ts">
  /**
   * El pasajero se presentó a abordar (ADR-032): queda chequeado, o en
   * tránsito si la salida ya inició. Lo valida el backend (estación donde
   * sube, ventana de la salida). «No se presentó» es Cancelar.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { chequearBoletos } from './api.ts'
  import Resumen from './Resumen.svelte'

  let { boleto, onlisto, oncerrar }: { boleto: BoletoFila; onlisto: () => void; oncerrar: () => void } = $props()
  let enviando = $state(false)
  let error = $state('')
  const porSalida = $derived(enlace('salidas-chequeo', {}, { salida: String(boleto.salidaId) }))

  async function chequear() {
    enviando = true
    error = ''
    try {
      await chequearBoletos(boleto.salidaId, { si: [boleto.id], no: [] })
      avisos.exito(`Boleto ${boleto.id} chequeado.`)
      onlisto()
      oncerrar()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo chequear el boleto.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="¿Se presentó el pasajero?" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <Resumen {boleto} />
    <p class="text-sm text-tinta-2">Queda {boleto.salidaEstado === 'iniciada' ? 'en tránsito, porque la salida ya inició' : 'chequeado'}.</p>
    {#if porSalida}<a href={porSalida} class="text-sm text-jade underline underline-offset-2">Chequear toda la salida</a>{/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" icono="how-to-reg-outline" ocupado={enviando} onclick={chequear}>Se presentó</Boton>
  {/snippet}
</Dialogo>
