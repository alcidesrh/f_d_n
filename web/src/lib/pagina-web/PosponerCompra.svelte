<script lang="ts">
  /** Posponer una compra en línea: los boletos que todavía no salen liberan su asiento; la venta, la factura y el importe siguen igual. Se reanuda con «Reasignar». */
  import { textoDeError } from '#lib/api/http.ts'
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { posponerCompra } from './api.ts'
  import ViajesCompra from './ViajesCompra.svelte'

  let { compra, oncerrar, onlisto }: { compra: CompraWeb; oncerrar: () => void; onlisto: (c: CompraWeb | null) => void } = $props()

  let motivo = $state('')
  let enviando = $state(false)
  let error = $state('')

  async function posponer() {
    if (!motivo.trim()) return
    enviando = true
    error = ''
    try {
      const r = await posponerCompra(compra.id, motivo.trim())
      const n = r.resultado.length
      avisos.exito(`${n} ${n === 1 ? 'boleto pospuesto: su asiento quedó libre' : 'boletos pospuestos: sus asientos quedaron libres'}`)
      onlisto(r.compra)
      oncerrar()
    } catch (e) {
      error = textoDeError(e)
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Posponer la compra #{compra.id}" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <ViajesCompra {compra} />
    <p class="rounded-md bg-ambar-suave px-3 py-2 text-sm text-ambar">Los asientos quedan libres para la venta. La venta, la factura y el importe no cambian. Para reanudar el viaje, reasígnelo a otra salida de la misma empresa.</p>
    <Campo etiqueta="Motivo" para="pc-motivo">
      <textarea id="pc-motivo" class="{control} h-auto py-2" rows="2" bind:value={motivo} maxlength="200" placeholder="El cliente cambiará la fecha más adelante" disabled={enviando}></textarea>
    </Campo>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" ocupado={enviando} disabled={!motivo.trim()} onclick={posponer}>Posponer</Boton>
  {/snippet}
</Dialogo>
