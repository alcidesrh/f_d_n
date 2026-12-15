<script lang="ts">
  /**
   * Anular una encomienda que no ha viajado. Si se pagó, su factura se anula
   * en el certificador. La que ya viajó solo se anula con una autorización
   * fuera de estado: sin una aprobada, se ofrece pedirla.
   */
  import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
  import { bloqueoAutorizable } from '#lib/autorizacion/reglas.ts'
  import type { FilaEncomienda } from '#lib/dominio/encomienda/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { errorVenta } from '#lib/venta/api.ts'
  import { anularEncomienda } from './api.ts'

  let { encomienda: e, onlisto, oncerrar }: { encomienda: FilaEncomienda; onlisto: () => void; oncerrar: () => void } = $props()

  let motivo = $state('')
  let enviando = $state(false)
  let error = $state('')
  let bloqueo = $state.raw<unknown>(null)

  async function anular() {
    enviando = true
    error = ''
    bloqueo = null
    try {
      await anularEncomienda(e.id, motivo.trim())
      avisos.exito(`Encomienda ${e.codigo} anulada.`)
      onlisto()
      oncerrar()
    } catch (x) {
      error = errorVenta(x)?.error ?? 'No se pudo anular.'
      bloqueo = bloqueoAutorizable(x) ? x : null
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Anular encomienda {e.codigo}" ancho="md" bind:abierto={() => true, (v) => !v && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p>{e.origen.nombre} → {e.destino.nombre}, {e.bultos} {e.bultos === 1 ? 'bulto' : 'bultos'}, {e.modalidad === 'interna' ? 'sin cobro' : e.total.texto}.</p>
    {#if e.fueraDeEstado}<p class="rounded-md bg-ambar-suave p-3 text-sm">{e.acciones.anular} Se anula con una autorización.</p>{/if}
    {#if e.estadoFacturacion === 'certificada'}<p class="rounded-md bg-ambar-suave p-3 text-sm">También se anula su factura en el certificador.</p>{/if}
    <label class="flex flex-col gap-1.5">
      <span class="text-sm font-medium text-tinta-2">Motivo</span>
      <textarea class="{control} h-auto py-2" rows="3" maxlength="255" bind:value={motivo} placeholder="P. ej. el cliente desistió del envío" disabled={enviando}></textarea>
      <span class="text-xs text-tinta-3">Al menos 5 letras.</span>
    </label>
    {#if error}
      <div class="flex flex-wrap items-center gap-3 rounded-md p-3 text-sm {bloqueo ? 'bg-ambar-suave' : 'bg-rojo-suave text-rojo'}">
        <span class="flex-1">{error}</span>
        {#if bloqueo}<Boton tam="sm" icono="verified-user-outline" onclick={() => (autorizaciones.ofrecer(bloqueo), oncerrar())}>Pedir autorización</Boton>{/if}
      </div>
    {/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="peligro" ocupado={enviando} disabled={motivo.trim().length < 5} onclick={anular}>Anular encomienda</Boton>
  {/snippet}
</Dialogo>
