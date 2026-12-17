<script lang="ts">
  /**
   * Todo lo de un boleto: viaje, pasajero, venta, documento y factura, pago
   * con tarjeta, los demás boletos de la venta y las reasignaciones. Los
   * relacionados se abren aquí mismo (`onver`).
   */
  import type { Snippet } from 'svelte'
  import { HttpError } from '#lib/api/http.ts'
  import { documentoTexto, etiquetaEstado } from '#lib/dominio/boleto/listado.ts'
  import type { DetalleBoleto } from '#lib/dominio/boleto/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchDetalleBoleto } from './api.ts'
  import EstadoBoleto from './EstadoBoleto.svelte'

  let { id, onver, onbitacora, oncerrar, navegador }: { id: number; onver: (id: number) => void; onbitacora: (id: number) => void; oncerrar: () => void; navegador?: Snippet } = $props()

  let b = $state<DetalleBoleto | null>(null)
  let error = $state('')
  let pedido = 0

  $effect(() => {
    const n = ++pedido
    b = null
    error = ''
    fetchDetalleBoleto(id).then(
      (d) => n === pedido && (b = d),
      (e) => n === pedido && (error = e instanceof HttpError ? e.message : 'No se pudo cargar el boleto.'),
    )
  })

  const cuando = (iso: string | null) => (iso ? `${fecha(iso)} ${hora(iso)}` : 'Sin fecha')

  async function copiarId() {
    try {
      await navigator.clipboard.writeText(String(id))
      avisos.exito('Id copiado.')
    } catch {
      avisos.error('El navegador no permitió copiar.')
    }
  }
</script>

{#snippet dato(titulo: string, cuerpo: Snippet)}
  <div class="min-w-0">
    <div class="text-sm text-tinta-3">{titulo}</div>
    <div class="mt-0.5">{@render cuerpo()}</div>
  </div>
{/snippet}

<Dialogo titulo="Boleto {id}" ancho="lg" bind:abierto={() => true, (x) => !x && oncerrar()}>
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
  {:else if !b}
    <div class="h-64 animate-pulse rounded-md bg-realce"></div>
  {:else}
    {@const d = b}
    <div class="flex flex-col gap-5">
      <div class="flex items-center gap-4">
        <div class="grid size-16 shrink-0 place-items-center rounded-md border-2 border-tinta">
          <span class="letrero text-3xl leading-none font-bold">{d.asiento}</span>
          <span class="-mt-2 text-xs text-tinta-3">clase {d.clase}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div class="letrero truncate text-xl font-semibold">{d.sube ?? '—'} → {d.baja ?? '—'}</div>
          <div class="truncate text-sm text-tinta-2">{d.rutaPuntas ?? d.ruta}</div>
        </div>
        <div class="text-right">
          <div class="letrero text-2xl font-bold tabular-nums">{d.precio?.texto ?? '—'}</div>
          {#if d.sinCobro}<div class="text-xs text-tinta-3">sin cobro</div>{/if}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <EstadoBoleto estado={d.estado} />
        <button type="button" class="inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs text-tinta-2 hover:bg-realce" onclick={copiarId}><Icono nombre="content-copy-outline" tam={14} />Copiar el id</button>
      </div>

      <div class="troquel"></div>

      <section class="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {#snippet salida()}
          <div class="font-medium">{cuando(d.salida.fecha)}</div>
          <div class="text-sm text-tinta-3">Salida {d.salida.id}, {d.salida.estado}{d.salida.bus ? `, bus ${d.salida.bus}` : ''}{d.salida.empresa ? `, ${d.salida.empresa}` : ''}</div>
        {/snippet}
        {@render dato('Salida', salida)}
        {#snippet pasajero()}
          <div class="font-medium">{d.clienteBoleto?.nombre ?? '—'}</div>
          {#if d.clienteBoleto?.documento}<div class="text-sm text-tinta-3">Documento {d.clienteBoleto.documento}</div>{/if}
        {/snippet}
        {@render dato('Pasajero', pasajero)}
        {#snippet venta()}
          <div class="font-medium">Venta {d.venta.id}, {cuando(d.creada)}</div>
          {#if d.usuario || d.username}<div class="text-sm">Vendió {d.usuario ?? d.username}{#if d.username && d.username !== d.usuario}<span class="text-tinta-3"> ({d.username})</span>{/if}</div>{/if}
          {#if d.venta.canal === 'web'}<div class="text-sm">En la página web</div>
          {:else if d.venta.agencia}<div class="text-sm">En la agencia {d.venta.agencia}</div>
          {:else if d.estacion}<div class="text-sm">En la estación {d.estacion}</div>{/if}
        {/snippet}
        {@render dato('Venta', venta)}
        {#snippet documento()}
          <div class="font-medium">{documentoTexto(d.documento)}</div>
          {#if d.factura}
            {#if d.factura.uuid}<div class="text-xs break-all text-tinta-3">{d.factura.uuid}</div>{/if}
            <div class="text-sm text-tinta-2">A {d.factura.receptorNombre}, NIT {d.factura.receptorNit}</div>
            {#if d.factura.anulada}<div class="text-sm text-rojo">Anulada el {fecha(d.factura.anulada)}{d.factura.motivoAnulacion ? `: ${d.factura.motivoAnulacion}` : ''}</div>{/if}
            {#if d.factura.urlPdf}<a href={d.factura.urlPdf} target="_blank" rel="noopener" class="text-sm text-jade underline underline-offset-2">PDF del certificador</a>{/if}
          {/if}
          {#if d.venta.errorFacturacion}<div class="text-sm text-rojo">{d.venta.errorFacturacion}</div>{/if}
        {/snippet}
        {@render dato('Documento', documento)}
        {#if d.referenciaExterna || d.autorizacion}
          {#snippet tarjeta()}
            {#if d.autorizacion}<div>Autorización {d.autorizacion}</div>{/if}
            {#if d.referenciaExterna}<div class="text-sm text-tinta-3">Referencia {d.referenciaExterna}</div>{/if}
          {/snippet}
          {@render dato('Pago con tarjeta', tarjeta)}
        {/if}
        {#if d.observacion}
          {#snippet obs()}<div>{d.observacion}</div>{/snippet}
          {@render dato('Observación', obs)}
        {/if}
      </section>

      {#if d.reasignadoDe || d.reasignadoA}
        <div class="flex flex-wrap gap-2">
          {#if d.reasignadoDe}{@const de = d.reasignadoDe}<Boton tam="sm" icono="undo" onclick={() => onver(de)}>Viene del boleto {de}</Boton>{/if}
          {#if d.reasignadoA}{@const a = d.reasignadoA}<Boton tam="sm" icono="redo" onclick={() => onver(a)}>Pasó al boleto {a}</Boton>{/if}
        </div>
      {/if}

      {#if d.otros.length}
        <section>
          <h3 class="mb-2 text-sm text-tinta-3">Otros boletos de la venta</h3>
          <div class="flex flex-wrap gap-1.5">
            {#each d.otros as o (o.id)}
              <button type="button" class="rounded-md border border-linea px-2 py-1 text-sm hover:bg-realce" onclick={() => onver(o.id)}>
                <span class="letrero font-bold">{o.asiento}</span> <span class="text-tinta-2">boleto {o.id}, {etiquetaEstado(o.estado).etiqueta.toLowerCase()}</span>
              </button>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  {/if}
  {#snippet pie()}
    {@render navegador?.()}
    <Boton variante="quieto" icono="history" disabled={!b} onclick={() => onbitacora(id)}>Bitácora</Boton>
    <Boton onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>
