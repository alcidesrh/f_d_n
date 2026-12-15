<script lang="ts">
  /**
   * Lo que hay detrás de un asiento ocupado: pasajero, cliente y venta (uno
   * por tramo vendido, con los otros asientos de la misma compra), o la
   * reserva web vigente. Quien audita ve la venta, no al pasajero.
   */
  import { Popover } from 'bits-ui'
  import { reimprimirBoletos } from '#lib/boleto/reimprimir.ts'
  import { permisosBoleto } from '#lib/boleto/permisos.svelte.ts'
  import type { BoletoACancelar } from '#lib/dominio/boleto/types.ts'
  import type { AsientoRelacionado, BoletoDeAsiento, DetalleAsiento } from '#lib/dominio/venta/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchDetalleAsiento } from './api.ts'

  let { salidaId, asientoId, ancla, onanular, onreasignar, oncancelar, oncerrar }: {
    salidaId: number
    asientoId: number
    ancla: HTMLElement
    onanular: (b: BoletoDeAsiento) => void
    onreasignar: (b: BoletoDeAsiento) => void
    oncancelar: (b: BoletoACancelar) => void
    oncerrar: () => void
  } = $props()

  let detalle = $state.raw<DetalleAsiento | null>(null)
  let error = $state('')
  let imprimiendo = $state<number | null>(null)

  $effect(() => {
    const [s, a] = [salidaId, asientoId]
    let vigente = true
    detalle = null
    error = ''
    void permisosBoleto.cargar()
    fetchDetalleAsiento(s, a)
      .then((d) => vigente && (detalle = d))
      .catch(() => vigente && (error = 'No se pudo cargar el detalle del asiento.'))
    return () => (vigente = false)
  })

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))
  // Lo de agencia se cobró aunque el legado lo marque voucher.
  const sinCobro = (b: BoletoDeAsiento) => b.venta.cortesia || (b.venta.voucher && b.venta.canal !== 'agencia')
  const etiquetaCanal = (b: BoletoDeAsiento) =>
    b.venta.voucher && b.venta.canal !== 'agencia' ? 'Voucher' : b.venta.cortesia ? 'Cortesía' : ({ estacion: 'Taquilla', agencia: 'Agencia', web: 'Página web' } as Record<string, string>)[b.venta.canal] ?? b.venta.canal
  const CANAL: Record<string, string> = { estacion: 'canal-estacion', agencia: 'canal-agencia', web: 'canal-web' }

  function enlaceDe(r: AsientoRelacionado) {
    if (r.salida == null || r.asiento == null || !r.fecha) return null
    return enlace('venta', {}, { fecha: r.fecha, salida: String(r.salida), asiento: String(r.asiento), ...(r.sube != null ? { sube: String(r.sube) } : {}), ...(r.baja != null ? { baja: String(r.baja) } : {}) })
  }

  async function imprimir(b: BoletoDeAsiento) {
    imprimiendo = b.id
    try {
      await reimprimirBoletos([b.id])
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se pudo reimprimir.')
    } finally {
      imprimiendo = null
    }
  }

  function cancelar(b: BoletoDeAsiento) {
    if (!detalle) return
    oncancelar({ id: b.id, asiento: detalle.asiento.numero, precio: b.precio, sube: b.trayecto.origen, baja: b.trayecto.destino, clienteBoleto: b.pasajero ? { nombre: b.pasajero.nombre } : null })
  }
</script>

{#snippet fila(etiqueta: string, valor: string | null | undefined)}
  {#if valor}<dt class="text-tinta-2">{etiqueta}</dt><dd class="min-w-0 text-right [overflow-wrap:anywhere]">{valor}</dd>{/if}
{/snippet}

<Popover.Root open={true} onOpenChange={(v) => !v && oncerrar()}>
  <Popover.Portal>
    <Popover.Content customAnchor={ancla} side="right" align="start" sideOffset={10} collisionPadding={12}
      class="z-40 flex max-h-[min(36rem,calc(100dvh-2rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto rounded-lg border border-linea-2 bg-papel p-4 text-sm shadow-[0_12px_32px_-12px_rgb(0_0_0/.35)]">
      {#if error}
        <p class="text-ambar">{error}</p>
      {:else if !detalle}
        <div class="h-36 animate-pulse rounded-md bg-realce"></div>
      {:else}
        <header class="flex items-baseline justify-between gap-2">
          <span><span class="letrero text-3xl leading-none font-bold">{detalle.asiento.numero}</span> <span class="text-tinta-2">clase {detalle.asiento.clase}</span></span>
          <Popover.Close class="grid size-8 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cerrar"><Icono nombre="close" /></Popover.Close>
        </header>

        {#if detalle.reserva}
          <section class="rounded-md border border-dashed border-preventa p-3">
            <p class="mb-1 font-semibold">Apartado en la página web</p>
            <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
              {@render fila('Tramo', `${detalle.reserva.trayecto.origen} → ${detalle.reserva.trayecto.destino}`)}
              {@render fila('Desde', fechaHora(detalle.reserva.creada))}
              {@render fila('Vence', fechaHora(detalle.reserva.expiraEn))}
            </dl>
          </section>
        {/if}

        {#each detalle.boletos as b (b.id)}
          <article class="flex flex-col gap-3 border-l-4 pl-3" style="border-color: var(--color-{CANAL[b.venta.canal] ?? 'linea-2'})">
            <div class="flex items-baseline justify-between gap-2">
              <span class="font-semibold">{b.trayecto.origen} → {b.trayecto.destino}</span>
              <span class="tabular-nums {sinCobro(b) ? 'text-tinta-2' : 'font-semibold'}">{sinCobro(b) ? etiquetaCanal(b) : (b.precio?.texto ?? '—')}</span>
            </div>
            {#if b.pasajero && !detalle.auditoria}
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                {@render fila('Pasajero', b.pasajero.nombre)}
                {@render fila(b.pasajero.tipoDocumento ?? 'Documento', b.pasajero.documento)}
                {@render fila('Nacionalidad', b.pasajero.nacionalidad)}
                {@render fila('Teléfono', b.pasajero.telefono)}
                {@render fila('Correo', b.pasajero.email)}
              </dl>
            {/if}
            {#if b.completo}
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-linea pt-2">
                {#if b.cliente && b.cliente.nombre !== b.pasajero?.nombre}{@render fila('Compró', b.cliente.nombre)}{/if}
                {@render fila('NIT', b.cliente?.nit)}
                {@render fila('Observación', b.observacion)}
                {#if detalle.auditoria}
                  {@render fila('Venta', String(b.venta.id))}
                  {@render fila('Fecha', b.venta.creada ? fechaHora(b.venta.creada) : null)}
                  {@render fila('Vendedor', b.venta.vendedor)}
                  {@render fila('Estación', b.venta.estacion ?? '—')}
                  {@render fila('Agencia', b.venta.agencia)}
                {/if}
              </dl>
              {#if b.relacionados?.length}
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-tinta-2">Misma compra</span>
                  {#each b.relacionados as r (r.id)}
                    {@const href = r.otraSalida ? enlaceDe(r) : null}
                    {#if href}
                      <a {href} class="inline-flex items-center gap-0.5 rounded bg-realce px-1.5 py-0.5 font-semibold text-jade hover:underline" title="En otra salida ({r.fecha})">{r.numero ?? '—'}<Icono nombre="arrow-outward" class="text-sm" /></a>
                    {:else}
                      <span class="rounded bg-realce px-1.5 py-0.5 font-semibold">{r.numero ?? '—'}</span>
                    {/if}
                  {/each}
                </div>
              {/if}
              <div class="flex flex-wrap gap-1.5">
                {#if b.operable && permisosBoleto.reasignar}<Boton tam="sm" icono="swap-horiz" onclick={() => onreasignar(b)}>Reasignar</Boton>{/if}
                {#if b.operable && permisosBoleto.anular}<Boton tam="sm" icono="cancel-outline" onclick={() => onanular(b)}>Anular</Boton>{/if}
                <Boton tam="sm" icono="print-outline" ocupado={imprimiendo === b.id} onclick={() => imprimir(b)}>Ticket</Boton>
                {#if b.operable && permisosBoleto.cancelar}<Boton tam="sm" variante="quieto" icono="person-off-outline" onclick={() => cancelar(b)}>No viaja</Boton>{/if}
              </div>
            {:else}
              <p class="text-tinta-2">Lo vendió otro usuario: no tienes acceso al detalle de esa venta.</p>
            {/if}
          </article>
        {/each}
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
