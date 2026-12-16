<script lang="ts">
  /**
   * Detalle de factura de boletos: un renglón por boleto vendido en el rango,
   * con su factura electrónica (DTE), la autorización de la tarjeta y la
   * referencia externa; en PDF o Excel. Permiso `reporte.ventas`.
   */
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cifrasDetalle, compacto, detalleInicial, detalleQuery, errorRango, type FiltroDetalle } from '#lib/dominio/reporte/filtro.ts'
  import type { FormatoReporte, OpcionesReporte, ResumenDetalle } from '#lib/dominio/reporte/tipos.ts'
  import Alcance from '#lib/reporte/Alcance.svelte'
  import Cifras from '#lib/reporte/Cifras.svelte'
  import Fechas from '#lib/reporte/Fechas.svelte'
  import MarcoReporte from '#lib/reporte/MarcoReporte.svelte'
  import { fetchArchivo, fetchOpciones, fetchResumen } from '#lib/reporte/api.ts'
  import { entregarReporte } from '#lib/reporte/entregar.ts'
  import { VistaPrevia } from '#lib/reporte/vista.svelte.ts'
  import { page } from '$app/state'
  import ReporteAlChat from '#lib/reporte/ReporteAlChat.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const ID = 'detalle-factura-boletos'
  /** Llegó desde una conversación del chat para adjuntarlo allí. */
  const desdeChat = $derived(page.url.searchParams.has('chat'))
  let opciones = $state.raw<OpcionesReporte | null>(null)
  let filtro = $state<FiltroDetalle>({ desde: null, hasta: null, estacion: null, empresa: null, autorizacion: '', referencia: '', soloTarjetas: false, soloReferencias: false })
  // Los textos se aplican al dejar de escribir.
  let autorizacion = $state('')
  let referencia = $state('')
  let espera: ReturnType<typeof setTimeout> | undefined
  let fallo = $state<string | null>(null)
  let generando = $state<FormatoReporte | null>(null)

  const vista = new VistaPrevia((q) => fetchResumen<ResumenDetalle>(ID, q))
  const query = $derived(opciones ? detalleQuery(filtro) : null)
  const problema = $derived(fallo ?? (opciones ? errorRango(filtro) : null))

  $effect(() => {
    const q = query
    untrack(() => vista.consultar(q))
  })
  $effect(() => () => (clearTimeout(espera), vista.detener()))

  onMount(async () => {
    try {
      opciones = await fetchOpciones()
      filtro = detalleInicial(opciones)
    } catch (e) {
      fallo = textoDeError(e) || 'No se pudieron cargar las opciones del reporte.'
    }
  })

  function escribir() {
    clearTimeout(espera)
    espera = setTimeout(() => ((filtro.autorizacion = autorizacion), (filtro.referencia = referencia)), 400)
  }

  async function generar(formato: FormatoReporte) {
    if (!query || !filtro.desde) return
    generando = formato
    const nombre = `detalle_factura_boletos_${compacto(filtro.desde)}_${compacto(filtro.hasta || filtro.desde)}`
    await entregarReporte(() => fetchArchivo(ID, query!, formato), formato, nombre)
    generando = null
  }
</script>

<MarcoReporte titulo="Detalle de factura de boletos" descripcion="Las facturas de los boletos vendidos, para conciliar con las tarjetas y con el certificador." {problema} cargando={vista.cargando} error={vista.error} listo={!!vista.datos} onreintentar={() => vista.reintentar()} nota="El PDF se abre en una pestaña nueva; el Excel se descarga.">
  <div class="grid grid-cols-1 gap-4 @lg:grid-cols-2">
    <Fechas id="detalle" etiqueta="Fecha de venta" desde={filtro.desde} hasta={filtro.hasta} oncambio={(d, h) => ((filtro.desde = d), (filtro.hasta = h))} />
    <Alcance id="detalle" etiquetaEstacion="Estación de venta" estaciones={opciones?.estaciones} empresas={opciones?.empresas} alcance={opciones?.alcance} estacion={filtro.estacion} empresa={filtro.empresa} onestacion={(v) => (filtro.estacion = v)} onempresa={(v) => (filtro.empresa = v)} />
    <Campo etiqueta="Autorización de tarjeta" para="detalle-autorizacion">
      <input id="detalle-autorizacion" class={control} maxlength="50" inputmode="numeric" placeholder="Número de autorización" bind:value={autorizacion} oninput={escribir} />
    </Campo>
    <Campo etiqueta="Referencia externa" para="detalle-referencia">
      <input id="detalle-referencia" class={control} maxlength="100" placeholder="Referencia de la pasarela" bind:value={referencia} oninput={escribir} />
    </Campo>
    <div class="flex flex-col gap-3 @lg:col-span-2 @lg:flex-row @lg:gap-8">
      <Interruptor activo={filtro.soloTarjetas} oncambio={(v) => (filtro.soloTarjetas = v)}>Solo los pagados con tarjeta</Interruptor>
      <Interruptor activo={filtro.soloReferencias} oncambio={(v) => (filtro.soloReferencias = v)}>Solo los que tienen referencia externa</Interruptor>
    </div>
  </div>

  {#snippet resumen()}
    {@const r = vista.datos!}
    <Cifras
      cifras={cifrasDetalle(r)}
      nota={!r.cantidad ? 'No hay boletos con estos parámetros.' : r.sinFactura ? `${r.sinFactura.toLocaleString('es-GT')} ${r.sinFactura === 1 ? 'boleto aparece' : 'boletos aparecen'} sin número DTE: pendientes de certificar o sin factura.` : null} />
  {/snippet}

  {#snippet acciones()}
    <Boton icono="table-chart-outline" ocupado={generando === 'xlsx'} disabled={!query || !!generando} onclick={() => generar('xlsx')}>Descargar Excel</Boton>
    <ReporteAlChat titulo="Detalle de factura de boletos" nombre={`detalle_factura_boletos_${compacto(filtro.desde ?? '')}_${compacto(filtro.hasta || filtro.desde || '')}.pdf`} archivo={() => fetchArchivo(ID, query!, 'pdf')} deshabilitado={!query} />
    <Boton variante={desdeChat ? 'normal' : 'principal'} icono="picture-as-pdf-outline" ocupado={generando === 'pdf'} disabled={!query || !!generando} onclick={() => generar('pdf')}>Generar PDF</Boton>
  {/snippet}
</MarcoReporte>
