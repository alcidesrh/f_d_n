<script lang="ts">
  /**
   * Todo de una encomienda: su recorrido, dónde está, quién la manda y a quién
   * va, los artículos con su precio, el cobro y la factura. Reimprime el
   * recibo y las guías, y abre la bitácora.
   */
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import type { DatosEncomienda } from '#lib/dominio/encomienda/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirGuias, imprimirRecibo } from '#lib/impresion/encomienda.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { fetchEncomienda } from './api.ts'
  import EstadoEncomienda from './EstadoEncomienda.svelte'
  import Recorrido from './Recorrido.svelte'

  let { id, onbitacora, oncerrar }: { id: number; onbitacora: (id: number) => void; oncerrar: () => void } = $props()

  let d = $state.raw<DatosEncomienda | null>(null)
  let error = $state('')
  let pedido = 0

  $effect(() => {
    const n = ++pedido
    d = null
    error = ''
    fetchEncomienda(id).then(
      (x) => n === pedido && (d = x),
      (e) => n === pedido && (error = e instanceof HttpError && e.status === 404 ? 'Esa encomienda no existe.' : textoDeError(e) || 'No se pudo cargar la encomienda.'),
    )
  })

  const cuando = (iso: string | null) => (iso ? `${fecha(iso)} ${hora(iso)}` : '—')
  const dondeEsta = $derived.by(() => {
    if (!d) return ''
    if (d.estado === 'entregada') return `Entregada el ${cuando(d.entregadaEn)}`
    if (d.estado === 'anulada') return 'Anulada'
    if (d.ubicacion) return `En la bodega de ${d.ubicacion.nombre}`
    if (d.salida) return `En el bus${d.salida.bus ? ` ${d.salida.bus}` : ''}, salida ${d.salida.id} del ${cuando(d.salida.fecha)}`
    return '—'
  })

  async function imprimir(que: 'recibo' | 'guias') {
    if (!d) return
    try {
      await (que === 'recibo' ? imprimirRecibo(d) : imprimirGuias(d))
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo imprimir.')
    }
  }
</script>

{#snippet persona(titulo: string, c: DatosEncomienda['remitente'])}
  <div class="min-w-0">
    <dt class="text-sm text-tinta-3">{titulo}</dt>
    <dd class="font-medium">{c.nombre}</dd>
    <dd class="text-sm text-tinta-2">NIT {c.nit}{c.telefono ? `, tel. ${c.telefono}` : ''}</dd>
  </div>
{/snippet}

<Dialogo titulo={d ? `Encomienda ${d.codigo}` : 'Encomienda'} ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-rojo">{error}</p>
  {:else if !d}
    <div class="h-64 animate-pulse rounded-md bg-realce"></div>
  {:else}
    <div class="@container flex flex-col gap-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-1">
          <p class="letrero text-2xl font-bold">{d.origen.nombre} → {d.destino.nombre}</p>
          <p class="text-sm text-tinta-2">{dondeEsta}</p>
        </div>
        <div class="flex flex-col items-end gap-1">
          <span class="letrero text-2xl font-bold tabular-nums">{d.modalidad === 'interna' ? 'Sin cobro' : d.total.texto}</span>
          <span class="flex gap-1.5">
            <EstadoEncomienda estado={d.estado} />
            <span class="inline-flex h-6 items-center rounded-full border border-linea-2 px-2.5 text-xs font-medium">{d.porCobrar ? 'Por cobrar' : d.modalidadEtiqueta}</span>
          </span>
        </div>
      </div>

      <Recorrido estado={d.estado} />

      <dl class="grid gap-x-6 gap-y-3 @xl:grid-cols-2">
        {@render persona('Remitente', d.remitente)}
        {@render persona('Destinatario', d.destinatario)}
        {#if d.receptor}{@render persona('La retiró', d.receptor)}{/if}
        <div>
          <dt class="text-sm text-tinta-3">Registrada</dt>
          <dd>{cuando(d.creada)}{d.usuario ? `, por ${d.usuario}` : ''}</dd>
        </div>
        <div>
          <dt class="text-sm text-tinta-3">Ruta y empresa</dt>
          <dd>{d.ruta?.nombre ?? 'Sin ruta elegida'}{d.empresa ? `, ${d.empresa.nombre}` : ''}</dd>
        </div>
        {#if d.venta}
          <div>
            <dt class="text-sm text-tinta-3">Viaja con</dt>
            <dd>La venta {d.venta}{d.boleto?.asiento ? `, asiento ${d.boleto.asiento}` : ''}</dd>
          </div>
        {/if}
      </dl>

      <table class="w-full border-collapse text-sm">
        <thead class="border-b border-linea text-tinta-2">
          <tr><th class="py-2 text-left font-medium">Artículo</th><th class="py-2 text-right font-medium">Bultos</th><th class="py-2 text-right font-medium">Por bulto</th><th class="py-2 text-right font-medium">Importe</th></tr>
        </thead>
        <tbody>
          {#each d.articulos as a (a.id)}
            <tr class="border-b border-linea">
              <td class="py-2 pr-3">{a.resumen}</td>
              <td class="py-2 text-right tabular-nums">{a.cantidad}</td>
              <td class="py-2 text-right whitespace-nowrap tabular-nums">{a.recargo.centavos ? `${a.tarifa.texto} + ${a.recargo.texto}` : a.tarifa.texto}</td>
              <td class="py-2 text-right whitespace-nowrap tabular-nums">{a.importe.texto}</td>
            </tr>
          {/each}
        </tbody>
        {#if d.descuento.centavos > 0}
          <tfoot><tr><td colspan="3" class="py-2 text-right text-tinta-2">Descuento por {d.bultos} bultos</td><td class="py-2 text-right tabular-nums">−{d.descuento.texto}</td></tr></tfoot>
        {/if}
      </table>

      {#if d.factura}
        <p class="text-sm">Factura {d.factura.serie}-{d.factura.numero} a {d.factura.receptorNombre} (NIT {d.factura.receptorNit}){d.tipoPago ? `, ${d.tipoPago}` : ''}{#if d.factura.anulada}<span class="ml-2 rounded-full bg-rojo-suave px-2 py-0.5 text-xs font-semibold text-rojo">Anulada</span>{/if}</p>
      {:else if d.contingencia}
        <p class="rounded-md bg-ambar-suave p-3 text-sm">La factura está en contingencia y se certifica después{d.numeroAcceso ? ` (número de acceso ${d.numeroAcceso})` : ''}.</p>
      {/if}
      {#if d.observacion}<p class="text-sm text-tinta-2">Observación: {d.observacion}</p>{/if}
      {#if d.motivoAnulacion}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">Se anuló: {d.motivoAnulacion}</p>{/if}
    </div>
  {/if}
  {#snippet pie()}
    <Boton variante="quieto" icono="history" disabled={!d} onclick={() => onbitacora(id)}>Bitácora</Boton>
    <Boton icono="label-outline" disabled={!d || d.estado === 'anulada'} onclick={() => imprimir('guias')}>Guías</Boton>
    <Boton icono="receipt-long-outline" disabled={!d} onclick={() => imprimir('recibo')}>Recibo</Boton>
  {/snippet}
</Dialogo>
