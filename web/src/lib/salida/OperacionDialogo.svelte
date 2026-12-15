<script lang="ts">
  /** Anular (no sale, pero se conserva) o eliminar (se borra) una salida, con la opción de llevarlo a las idénticas. */
  import { textoDeError } from '#lib/api/http.ts'
  import type { ResultadoOperacion, SalidaFila } from '#lib/dominio/salida/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { anularSalida, eliminarSalida } from './api.ts'
  import { fechaMedia } from './formato.ts'
  import Propagacion from './Propagacion.svelte'

  let { salida, operacion, onhecho, oncerrar }: { salida: SalidaFila; operacion: 'anular' | 'eliminar'; onhecho: (r: ResultadoOperacion) => void; oncerrar: () => void } = $props()
  let propagar = $state(false)
  let trabajando = $state(false)
  let error = $state('')
  const anular = $derived(operacion === 'anular')

  async function confirmar() {
    trabajando = true
    error = ''
    try {
      onhecho(anular ? await anularSalida(salida.id, propagar) : await eliminarSalida(salida.id, propagar))
    } catch (e) {
      error = textoDeError(e)
    } finally {
      trabajando = false
    }
  }
</script>

<Dialogo titulo={anular ? 'Anular la salida' : 'Eliminar la salida'} descripcion="{salida.ruta.nombre}, {fechaMedia(salida.fecha)}{salida.bus ? `, bus ${salida.bus.codigo}` : ''}" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-tinta-2">
      {anular ? 'Deja de venderse y no sale, pero queda registrada como anulada.' : 'Se borra. Si ya tiene historial de boletos no se puede borrar: en ese caso, anúlala.'}
    </p>
    <Propagacion salidaId={salida.id} verbo={anular ? 'anulará' : 'eliminará'} bind:propagar />
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="peligro" icono={anular ? 'block' : 'delete-outline'} ocupado={trabajando} onclick={confirmar}>{anular ? 'Anular' : 'Eliminar'}</Boton>
  {/snippet}
</Dialogo>
