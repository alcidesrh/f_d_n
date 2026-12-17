<script lang="ts">
  /**
   * Lo que hay detrás de un asiento ocupado: quién viaja, dónde sube y dónde
   * baja, y la venta (uno por tramo vendido, con los otros asientos de la
   * misma compra), o la reserva web vigente. Abajo de cada boleto, sus
   * acciones de /boletos, solo con ícono (el nombre va en el tooltip). Quien
   * audita ve la venta, no al pasajero.
   */
  import { Popover } from 'bits-ui'
  import { fetchBoletosListado, fetchOpcionesBoletos } from '#lib/boleto/api.ts'
  import { ACCIONES } from '#lib/boleto/acciones.ts'
  import { aQuery, disponibilidad, filtroInicial, paginaInicial, type AccionBoleto } from '#lib/dominio/boleto/listado.ts'
  import type { BoletoFila, PuedeBoleto } from '#lib/dominio/boleto/types.ts'
  import type { AsientoRelacionado, BoletoDeAsiento, DetalleAsiento } from '#lib/dominio/venta/types.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchDetalleAsiento } from './api.ts'

  let { salidaId, asientoId, ancla, onaccion, oncerrar }: {
    salidaId: number
    asientoId: number
    ancla: HTMLElement
    /** Una acción del boleto, con su fila de /boletos (la misma que usa esa pantalla). */
    onaccion: (accion: AccionBoleto, boleto: BoletoFila) => void
    oncerrar: () => void
  } = $props()

  let detalle = $state.raw<DetalleAsiento | null>(null)
  let error = $state('')
  /** La fila de /boletos de cada boleto del asiento: `undefined` mientras carga, `null` si no se pudo leer. */
  let filas = $state.raw<Record<number, BoletoFila | null | undefined>>({})
  let puede = $state.raw<PuedeBoleto | null>(null)

  $effect(() => {
    const [s, a] = [salidaId, asientoId]
    let vigente = true
    detalle = null
    error = ''
    filas = {}
    puede = null
    void cargar(s, a, () => vigente)
    return () => (vigente = false)
  })

  async function cargar(salida: number, asiento: number, vigente: () => boolean) {
    try {
      const d = await fetchDetalleAsiento(salida, asiento)
      if (!vigente()) return
      detalle = d
      filas = Object.fromEntries(d.boletos.map((b) => [b.id, undefined]))
      const [opciones, leidas] = await Promise.all([fetchOpcionesBoletos().catch(() => null), Promise.all(d.boletos.map((b) => leerFila(b.id)))])
      if (!vigente()) return
      puede = opciones?.puede ?? null
      filas = Object.fromEntries(d.boletos.map((b, i) => [b.id, leidas[i] ?? null]))
    } catch {
      if (vigente()) error = 'No se pudo cargar el detalle del asiento.'
    }
  }

  /** El boleto como lo lista /boletos: así sus acciones se deciden igual. */
  async function leerFila(id: number): Promise<BoletoFila | null> {
    try {
      const pagina = await fetchBoletosListado(aQuery({ ...filtroInicial(), id }, paginaInicial()))
      return pagina.items.find((b) => b.id === id) ?? null
    } catch {
      return null
    }
  }

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))
  // Lo de agencia se cobró aunque el legado lo marque voucher.
  const sinCobro = (b: BoletoDeAsiento) => b.venta.cortesia || (b.venta.voucher && b.venta.canal !== 'agencia')
  const etiquetaCanal = (b: BoletoDeAsiento) =>
    b.venta.voucher && b.venta.canal !== 'agencia' ? 'Voucher' : b.venta.cortesia ? 'Cortesía' : ({ estacion: 'Taquilla', agencia: 'Agencia', web: 'Página web' } as Record<string, string>)[b.venta.canal] ?? b.venta.canal
  const CANAL: Record<string, string> = { estacion: 'canal-estacion', agencia: 'canal-agencia', web: 'canal-web' }
  /** El pasajero; si no hay, quien compró. Quien audita no ve al pasajero. */
  const nombreDe = (b: BoletoDeAsiento) => (!detalle?.auditoria && b.pasajero?.nombre) || b.cliente?.nombre || 'Sin nombre'

  function enlaceDe(r: AsientoRelacionado) {
    if (r.salida == null || r.asiento == null || !r.fecha) return null
    return enlace('venta', {}, { fecha: r.fecha, salida: String(r.salida), asiento: String(r.asiento), ...(r.sube != null ? { sube: String(r.sube) } : {}), ...(r.baja != null ? { baja: String(r.baja) } : {}) })
  }
</script>

{#snippet fila(etiqueta: string, valor: string | null | undefined)}
  {#if valor}<dt class="text-tinta-2">{etiqueta}</dt><dd class="min-w-0 text-right [overflow-wrap:anywhere]">{valor}</dd>{/if}
{/snippet}

{#snippet acciones(b: BoletoDeAsiento)}
  {@const f = filas[b.id]}
  {#if f === undefined}
    <div class="h-9 animate-pulse rounded-md bg-realce" aria-busy="true"></div>
  {:else if !f || !puede}
    <p class="text-sm text-tinta-3">No se pudieron leer las acciones de este boleto.</p>
  {:else}
    {@const estados = disponibilidad(f, puede)}
    <div class="flex flex-wrap items-center justify-center gap-0.5 border-t border-linea pt-2" role="toolbar" aria-label="Acciones del boleto {b.id}">
      {#each ACCIONES as grupo, gi (gi)}
        {#if gi > 0}<span class="mx-0.5 h-6 w-px bg-linea" aria-hidden="true"></span>{/if}
        {#each grupo as a (a.accion)}
          {@const e = estados[a.accion]}
          {#if e.visible}
            <button type="button" class="relative grid size-9 place-items-center rounded-md disabled:pointer-events-none disabled:opacity-40 {a.peligro ? 'text-rojo hover:bg-rojo-suave' : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
              disabled={!e.habilitada} aria-label={a.etiqueta} title="{a.etiqueta}: {e.motivo ?? a.ayuda}" onclick={() => onaccion(a.accion, f)}>
              <Icono nombre={a.icono} tam={20} />
              {#if e.conAutorizacion}<Icono nombre="lock-outline" tam={12} class="absolute right-1 bottom-1 opacity-70" />{/if}
            </button>
          {/if}
        {/each}
      {/each}
    </div>
  {/if}
{/snippet}

<Popover.Root open={true} onOpenChange={(v) => !v && oncerrar()}>
  <Popover.Portal>
    <Popover.Content customAnchor={ancla} side="right" align="start" sideOffset={10} collisionPadding={12}
      class="z-40 flex max-h-[min(40rem,calc(100dvh-2rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto rounded-lg border border-linea-2 bg-papel p-4 text-sm shadow-[0_12px_32px_-12px_oklch(0_0_0/0.35)]">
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
            <div class="flex items-start justify-between gap-2">
              <p class="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{nombreDe(b)}</p>
              <span class="shrink-0 tabular-nums {sinCobro(b) ? 'text-tinta-2' : 'font-semibold'}">{sinCobro(b) ? etiquetaCanal(b) : (b.precio?.texto ?? '—')}</span>
            </div>
            <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
              {@render fila('Sube en', b.trayecto.origen)}
              {@render fila('Baja en', b.trayecto.destino)}
            </dl>

            {#if b.pasajero && !detalle.auditoria}
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                {@render fila(b.pasajero.tipoDocumento ?? 'Documento', b.pasajero.documento)}
                {@render fila('Nacionalidad', b.pasajero.nacionalidad)}
                {@render fila('Teléfono', b.pasajero.telefono)}
                {@render fila('Correo', b.pasajero.email)}
              </dl>
            {/if}
            {#if b.completo}
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-linea pt-2">
                {#if b.cliente && b.cliente.nombre !== nombreDe(b)}{@render fila('Compró', b.cliente.nombre)}{/if}
                {@render fila('Observación', b.observacion)}
                {#if detalle.auditoria}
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
              {@render acciones(b)}
            {:else}
              <p class="text-tinta-2">Lo vendió otro usuario: no tienes acceso al detalle de esa venta.</p>
            {/if}
          </article>
        {/each}
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
