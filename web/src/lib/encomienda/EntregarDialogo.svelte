<script lang="ts">
  /**
   * Entregar una encomienda que llegó a su destino: quién la retira (si no se
   * elige, su destinatario) y, si es por cobrar, el cobro con su factura (por
   * defecto a quien la retira). Si el certificador falla no se entrega: se
   * reintenta o, con permiso, se entrega en contingencia. Lo cobrado imprime
   * su comprobante.
   */
  import { untrack } from 'svelte'
  import type { ContextoEncomienda, FilaEncomienda } from '#lib/dominio/encomienda/types.ts'
  import type { Cliente, ErrorVenta } from '#lib/dominio/venta/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirRecibo } from '#lib/impresion/encomienda.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import FalloFacturacion from '#lib/venta/FalloFacturacion.svelte'
  import { errorVenta } from '#lib/venta/api.ts'
  import { entregarEncomienda } from './api.ts'
  import { monedaInicial, tipoPagoInicial } from './cobro.ts'

  let { encomienda: e, contexto, onlisto, oncerrar }: { encomienda: FilaEncomienda; contexto: ContextoEncomienda | null; onlisto: () => void; oncerrar: () => void } = $props()

  let receptor = $state.raw<Cliente | null>(null)
  let clienteFactura = $state.raw<Cliente | null>(null)
  let tipoPago = $state<number | null>(untrack(() => tipoPagoInicial(contexto)))
  let moneda = $state<number | null>(untrack(() => monedaInicial(contexto)))
  let enviando = $state(false)
  let error = $state('')
  let fallo = $state.raw<ErrorVenta | null>(null)

  async function entregar(sinFactura = false) {
    enviando = true
    error = ''
    try {
      const datos = await entregarEncomienda(e.id, {
        receptor: receptor?.id ?? null,
        clienteFactura: clienteFactura?.id ?? null,
        tipoPago: e.porCobrar ? tipoPago : null,
        moneda: e.porCobrar ? moneda : null,
        sinFacturaElectronica: sinFactura,
      })
      fallo = null
      avisos.exito(`Encomienda ${e.codigo} entregada.`)
      if (e.porCobrar) void imprimirRecibo(datos, false).catch(() => avisos.error('No se pudo imprimir el comprobante.'))
      onlisto()
      oncerrar()
    } catch (x) {
      const err = errorVenta(x)
      if (err?.codigo === 'facturacion') fallo = err
      else error = err?.error ?? 'No se pudo entregar.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Entregar {e.codigo}" ancho="md" bind:abierto={() => true, (v) => !v && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      <dt class="text-tinta-3">Lleva</dt><dd>{e.bultos} {e.bultos === 1 ? 'bulto' : 'bultos'}, {e.contenido}</dd>
      <dt class="text-tinta-3">Manda</dt><dd>{e.remitente.nombre}</dd>
      <dt class="text-tinta-3">Para</dt><dd>{e.destinatario.nombre}{e.destinatario.documento ? `, documento ${e.destinatario.documento}` : ''}</dd>
    </dl>
    <div class="flex flex-col gap-1.5">
      <label for="entrega-receptor" class="text-sm font-medium text-tinta-2">La retira</label>
      <ClienteBuscador id="entrega-receptor" cliente={receptor} onelegir={(c) => (receptor = c)} placeholder="{e.destinatario.nombre} (destinatario)" />
    </div>
    {#if e.porCobrar}
      <div class="flex items-baseline justify-between rounded-md bg-asfalto px-4 py-3 text-sobre-asfalto">
        <span class="text-sm">Por cobrar</span>
        <span class="letrero text-3xl font-bold text-ambar-asfalto tabular-nums">{e.total.texto}</span>
      </div>
      <div class="flex flex-col gap-1.5">
        <label for="entrega-factura" class="text-sm font-medium text-tinta-2">Facturar a</label>
        <ClienteBuscador id="entrega-factura" cliente={clienteFactura} onelegir={(c) => (clienteFactura = c)} placeholder="Quien la retira" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Tipo de pago</span>
          <select class={seleccion} bind:value={tipoPago}>{#each contexto?.tiposPago ?? [] as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}</select>
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Moneda</span>
          <select class={seleccion} bind:value={moneda}>{#each contexto?.monedas ?? [] as m (m.id)}<option value={m.id}>{m.sigla}</option>{/each}</select>
        </label>
      </div>
    {/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" icono="handshake-outline" ocupado={enviando} onclick={() => entregar(false)}>{e.porCobrar ? 'Cobrar y entregar' : 'Entregar'}</Boton>
  {/snippet}
</Dialogo>
{#if fallo}
  <FalloFacturacion {fallo} ocupado={enviando} consecuencia="La encomienda no se entregó ni se cobró." oncancelar={() => (fallo = null)} onreintentar={(sin) => entregar(sin)} />
{/if}
