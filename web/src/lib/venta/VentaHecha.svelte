<script lang="ts">
  /** Venta registrada: cada comprobante con su factura, su ticket y su PDF. */
  import { sumarImportes } from '#lib/dominio/venta/modelo.ts'
  import type { Comprobante } from '#lib/dominio/venta/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirTicket } from '#lib/impresion/ticket.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchComprobantePdf } from './api.ts'
  import { fechaCorta } from './estado.svelte.ts'

  let { comprobantes, reasignacion = false, oncerrar }: { comprobantes: Comprobante[]; reasignacion?: boolean; oncerrar: () => void } = $props()

  let descargando = $state<number | null>(null)
  const varias = $derived(comprobantes.length > 1)
  const titulo = $derived(reasignacion ? 'Reasignación registrada' : varias ? `${comprobantes.length} ventas registradas` : 'Venta registrada')
  const total = $derived(sumarImportes(comprobantes.map((c) => c.total))?.texto ?? '—')

  function mensaje(c: Comprobante) {
    if (reasignacion) return 'Boletos reasignados. Imprime el ticket nuevo y entrégalo al pasajero.'
    if (c.cortesia) return 'Cortesía emitida.'
    if (c.estadoFacturacion === 'certificada') return 'Factura electrónica certificada.'
    if (c.estadoFacturacion === 'pendiente') return 'Venta en contingencia: la factura se certificará después.'
    return c.canal === 'agencia' ? 'Venta de agencia registrada, descontada del saldo.' : 'Venta registrada.'
  }
  const pendiente = (c: Comprobante) => !reasignacion && c.estadoFacturacion === 'pendiente'

  async function pdf(c: Comprobante) {
    descargando = c.id
    try {
      const url = URL.createObjectURL(await fetchComprobantePdf(c.id))
      window.open(url, '_blank', 'noopener')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      avisos.error('No se pudo generar el PDF.')
    } finally {
      descargando = null
    }
  }
  async function imprimirTodos() {
    for (const c of comprobantes) await imprimirTicket(c)
  }
</script>

<Dialogo {titulo} ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    {#each comprobantes as c (c.id)}
      <section class="flex flex-col gap-3 {varias ? 'rounded-md border border-linea p-3' : ''}">
        <p class="flex items-center gap-2 font-medium {pendiente(c) ? 'text-ambar' : 'text-jade'}">
          <Icono nombre={pendiente(c) ? 'schedule-outline' : 'check-circle-outline'} />{mensaje(c)}
        </p>
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          {#if varias && c.origen && c.destino}
            <dt class="text-tinta-2">Viaje</dt>
            <dd>{c.origen.nombre} → {c.destino.nombre}{#if c.salida}, {fechaCorta(c.salida.salidaOrigen)}{/if}</dd>
          {/if}
          <dt class="text-tinta-2">Venta</dt><dd class="tabular-nums">{c.codigoBarras}</dd>
          {#if c.factura}<dt class="text-tinta-2">Factura</dt><dd>serie {c.factura.serie}, número {c.factura.numero}</dd>{/if}
          {#if c.numeroAcceso}<dt class="text-tinta-2">Acceso SAT</dt><dd class="tabular-nums">{c.numeroAcceso}</dd>{/if}
          <dt class="text-tinta-2">Asientos</dt><dd>{c.boletos.map((b) => b.asiento).join(', ')}</dd>
          <dt class="text-tinta-2">Total</dt><dd class="font-semibold">{c.total.texto}</dd>
        </dl>
        <div class="flex flex-wrap justify-end gap-2">
          {#if c.factura?.urlPdf}<a href={c.factura.urlPdf} target="_blank" rel="noopener" class="inline-flex h-8 items-center gap-1 rounded-md px-3 text-sm font-medium text-jade hover:bg-realce">Factura en la SAT<Icono nombre="arrow-outward" tam={16} /></a>{/if}
          <Boton tam="sm" icono="picture-as-pdf-outline" ocupado={descargando === c.id} onclick={() => pdf(c)}>PDF</Boton>
          <Boton tam="sm" icono="print-outline" onclick={() => imprimirTicket(c)}>Imprimir ticket</Boton>
        </div>
      </section>
    {/each}
    {#if varias}<p class="text-right"><span class="text-tinta-2">Total cobrado</span> <span class="ml-2 font-semibold tabular-nums">{total}</span></p>{/if}
  </div>
  {#snippet pie()}
    {#if varias}<Boton icono="print-outline" onclick={imprimirTodos}>Imprimir todos</Boton>{/if}
    <Boton variante="principal" onclick={oncerrar}>{reasignacion ? 'Listo' : 'Nueva venta'}</Boton>
  {/snippet}
</Dialogo>
