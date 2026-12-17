<script lang="ts">
  /**
   * Ver una salida: el croquis con el estado de cada asiento (como en la
   * taquilla; un ocupado abre su detalle para anular, reasignar o cancelar),
   * la ocupación por canal, los boletos agrupados, quién la programó, el
   * costo de combustible y los manifiestos.
   */
  import { goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import { descargarBoletoPdf } from '#lib/boleto/pdf.ts'
  import { reimprimirBoletos } from '#lib/boleto/reimprimir.ts'
  import EnviarPorChat from '#lib/chat/EnviarPorChat.svelte'
  import type { AccionBoleto } from '#lib/dominio/boleto/listado.ts'
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import CancelarDialogo from '#lib/boleto/CancelarDialogo.svelte'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import Leyenda from '#lib/croquis/Leyenda.svelte'
  import type { BoletoACancelar } from '#lib/dominio/boleto/types.ts'
  import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
  import type { DetalleSalida, TipoManifiesto } from '#lib/dominio/salida/types.ts'
  import { conteosPorEstado, estadoEnMapa } from '#lib/dominio/venta/modelo.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import DetalleAsiento from '#lib/venta/DetalleAsiento.svelte'
  import { fetchDetalle } from './api.ts'
  import BoletosSalida from './BoletosSalida.svelte'
  import EstadoSalida from './EstadoSalida.svelte'
  import { fechaLarga, fechaMedia } from './formato.ts'
  import { abrirManifiesto, MANIFIESTOS } from './manifiesto.ts'

  let { id, oncerrar }: { id: number; oncerrar: () => void } = $props()
  type Estado = ReturnType<ReturnType<typeof estadoEnMapa>>
  const LEYENDA: Estado[] = ['disponible', 'ocupado', 'ocupado-web', 'ocupado-agencia', 'reservado', 'cortesia', 'voucher']

  let detalle = $state.raw<DetalleSalida | null>(null)
  let error = $state('')
  let generando = $state<TipoManifiesto | null>(null)
  let inspeccion = $state.raw<{ asiento: number; ancla: HTMLElement } | null>(null)
  let anular = $state<number[]>([])
  let cancelar = $state.raw<BoletoACancelar | null>(null)
  let chatDe = $state<number | null>(null)

  const estado = $derived(estadoEnMapa(detalle?.ocupados ?? [], []))
  const conteos = $derived(conteosPorEstado(detalle?.croquis ?? [], estado))
  const asientos = $derived(detalle?.croquis.filter((e) => e.tipo === 'asiento').length ?? 0)
  const ocupados = $derived(detalle?.ocupados.length ?? 0)
  const dinero = (n: number, moneda = 'GTQ') => new Intl.NumberFormat('es-GT', { style: 'currency', currency: moneda }).format(n)

  let pedido = 0
  async function cargar() {
    const n = ++pedido
    error = ''
    try {
      const r = await fetchDetalle(id)
      if (n === pedido) detalle = r
    } catch (e) {
      if (n === pedido) error = textoDeError(e)
    }
  }
  $effect(() => {
    void id
    detalle = null
    void cargar()
  })

  async function generar(tipo: TipoManifiesto) {
    generando = tipo
    await abrirManifiesto(id, tipo)
    generando = null
  }
  function reasignar(boleto: { id: number }) {
    inspeccion = null
    const href = enlace('venta', {}, { reasignar: String(boleto.id) })
    oncerrar()
    if (href) void goto(href)
  }
  /** Las acciones del detalle de un asiento; las que piden su propia pantalla se abren en Boletos. */
  async function accionBoleto(a: AccionBoleto, b: BoletoFila) {
    inspeccion = null
    switch (a) {
      case 'reasignar':
        reasignar(b)
        break
      case 'anular':
        anular = [b.id]
        break
      case 'cancelar':
        cancelar = b
        break
      case 'chat':
        chatDe = b.id
        break
      case 'factura':
        try {
          await reimprimirBoletos([b.id])
        } catch (e) {
          avisos.error(textoDeError(e) || 'No se pudo reimprimir.')
        }
        break
      case 'pdf':
        await descargarBoletoPdf(b.id)
        break
      default: {
        const href = enlace('boletos', {}, { id: String(b.id) })
        oncerrar()
        if (href) void goto(href)
      }
    }
  }
  const verOcupado = (a: AsientoCroquis, ancla: HTMLElement) => a.id != null && (inspeccion = { asiento: a.id, ancla })
  const costo = $derived(detalle?.costoCombustible)
  const MOTIVO_COSTO = { sin_bus: 'La salida no tiene bus.', ruta_sin_km: 'La ruta no tiene kilómetros.', sin_precio: 'No hay precio del combustible.' } as const

  /** Boletos que entraron o salieron de esta salida, en una línea. */
  const movimientos = $derived.by(() => {
    if (!detalle) return ''
    const { reasignados: r, anulados } = detalle.boletos
    return [
      r.recibidos.length ? `${r.recibidos.length} llegaron de otra salida` : '',
      r.enviados.length ? `${r.enviados.length} se fueron a otra` : '',
      anulados.length ? `${anulados.length} anulados` : '',
    ].filter(Boolean).join(', ')
  })
</script>

<Dialogo titulo={detalle ? fechaLarga(detalle.salida) : 'Salida'} descripcion={detalle ? `${detalle.ruta.nombre}, salida ${detalle.id}` : undefined} ancho="xl" bind:abierto={() => true, (x) => !x && oncerrar()}>
  {#if error}
    <div class="flex flex-col items-start gap-2">
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
      <Boton variante="quieto" tam="sm" icono="refresh" onclick={cargar}>Reintentar</Boton>
    </div>
  {:else if !detalle}
    <div class="h-96 animate-pulse rounded-md bg-realce"></div>
  {:else}
    <div class="@container flex flex-col gap-5">
      <dl class="grid grid-cols-2 gap-x-6 gap-y-3 text-sm @2xl:grid-cols-4">
        <div><dt class="text-tinta-3">Estado</dt><dd class="mt-0.5"><EstadoSalida estado={detalle.estado} pausada={detalle.ventaPausada} /></dd></div>
        <div><dt class="text-tinta-3">Empresa</dt><dd>{detalle.empresa?.nombre ?? '—'}</dd></div>
        <div><dt class="text-tinta-3">Bus</dt><dd>{detalle.bus ? `${detalle.bus.codigo}${detalle.bus.gama ? `, ${detalle.bus.gama}` : ''}` : 'Sin bus'}</dd></div>
        <div><dt class="text-tinta-3">Pilotos</dt><dd>{detalle.pilotos.join(' y ') || '—'}</dd></div>
        <div><dt class="text-tinta-3">La programó</dt><dd>{detalle.creadaPor ?? 'Sistema anterior'}{#if detalle.creadaEn}<span class="block text-xs text-tinta-3">{fechaMedia(detalle.creadaEn)}</span>{/if}</dd></div>
        <div><dt class="text-tinta-3">Cobrado</dt><dd class="font-semibold tabular-nums">{detalle.resumen.ingresos ? detalle.resumen.ingresos.texto : '—'}</dd></div>
        <div class="col-span-2">
          <dt class="text-tinta-3">Combustible</dt>
          <dd>
            {#if costo?.costo != null}
              <span class="font-semibold tabular-nums">{dinero(costo.costo, costo.moneda)}</span>
              <span class="text-tinta-3">, {costo.galones?.toFixed(1)} galones a {costo.precioGalon != null ? dinero(costo.precioGalon, costo.moneda) : '—'}{costo.precioEstimado ? ' (precio de un día anterior)' : ''}</span>
            {:else}
              <span class="text-tinta-3">{costo?.motivo ? MOTIVO_COSTO[costo.motivo] : '—'}</span>
            {/if}
          </dd>
        </div>
      </dl>

      <div class="grid items-start gap-6 @3xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <section class="flex flex-col items-center gap-3" aria-label="Croquis">
          {#if detalle.croquis.length}
            <div class="max-w-full overflow-x-auto"><Croquis elementos={detalle.croquis} {estado} inspeccionable onocupado={verOcupado} /></div>
            <p class="text-sm text-tinta-2"><span class="font-semibold text-tinta tabular-nums">{ocupados}</span> de {asientos} ocupados</p>
            <Leyenda estados={LEYENDA} {conteos} />
          {:else}
            <p class="py-6 text-sm text-tinta-3">La salida no tiene bus con croquis.</p>
          {/if}
        </section>
        <section class="flex min-w-0 flex-col gap-3" aria-label="Boletos">
          <h3 class="font-semibold">Boletos</h3>
          <BoletosSalida boletos={detalle.boletos} />
          {#if movimientos}<p class="text-sm text-tinta-3">{movimientos}.</p>{/if}
        </section>
      </div>
    </div>
  {/if}
  {#snippet pie()}
    {#each MANIFIESTOS as m (m.tipo)}
      <Boton icono={m.icono} ocupado={generando === m.tipo} onclick={() => generar(m.tipo)}>{m.etiqueta}</Boton>
    {/each}
    <Boton variante="principal" onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>

{#if inspeccion}
  {#key inspeccion.asiento}
    <DetalleAsiento salidaId={id} asientoId={inspeccion.asiento} ancla={inspeccion.ancla}
      onaccion={accionBoleto}
      oncerrar={() => (inspeccion = null)} />
  {/key}
{/if}
{#if anular.length}<AnularDialogo ids={anular} onlisto={() => void cargar()} oncerrar={() => (anular = [])} />{/if}
{#if cancelar}<CancelarDialogo boleto={cancelar} onlisto={() => void cargar()} oncerrar={() => (cancelar = null)} />{/if}
{#if chatDe !== null}<EnviarPorChat referencias={[{ tipo: 'BoletoAsiento', id: chatDe }]} oncerrar={() => (chatDe = null)} />{/if}
