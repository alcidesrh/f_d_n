<script lang="ts">
  /**
   * Cuadre de voucher: los boletos emitidos sin cobro (voucher o cortesía)
   * en el rango, por estación y día de venta, con su importe (PDF).
   * Permiso `reporte.ventas`.
   */
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cifrasVoucher, compacto, errorRango, voucherInicial, voucherQuery, type FiltroVoucher } from '#lib/dominio/reporte/filtro.ts'
  import type { OpcionesReporte, ResumenVoucher } from '#lib/dominio/reporte/tipos.ts'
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

  const ID = 'cuadre-voucher'
  /** Llegó desde una conversación del chat para adjuntarlo allí. */
  const desdeChat = $derived(page.url.searchParams.has('chat'))
  let opciones = $state.raw<OpcionesReporte | null>(null)
  let filtro = $state<FiltroVoucher>({ desde: null, hasta: null, estacion: null, empresa: null })
  let fallo = $state<string | null>(null)
  let generando = $state(false)

  const vista = new VistaPrevia((q) => fetchResumen<ResumenVoucher>(ID, q))
  const query = $derived(opciones ? voucherQuery(filtro) : null)
  const problema = $derived(fallo ?? (opciones ? errorRango(filtro) : null))

  $effect(() => {
    const q = query
    untrack(() => vista.consultar(q))
  })
  $effect(() => () => vista.detener())

  onMount(async () => {
    try {
      opciones = await fetchOpciones()
      filtro = voucherInicial(opciones)
    } catch (e) {
      fallo = textoDeError(e) || 'No se pudieron cargar las opciones del reporte.'
    }
  })

  async function generar() {
    if (!query || !filtro.desde) return
    generando = true
    await entregarReporte(() => fetchArchivo(ID, query!, 'pdf'), 'pdf', `cuadre_voucher_${compacto(filtro.desde)}`)
    generando = false
  }
</script>

<MarcoReporte titulo="Cuadre de voucher" descripcion="Los boletos emitidos como voucher o cortesía, por estación y día de venta." {problema} cargando={vista.cargando} error={vista.error} listo={!!vista.datos} onreintentar={() => vista.reintentar()}>
  <div class="grid grid-cols-1 gap-4 @lg:grid-cols-2">
    <Fechas id="voucher" etiqueta="Fecha de venta" desde={filtro.desde} hasta={filtro.hasta} oncambio={(d, h) => ((filtro.desde = d), (filtro.hasta = h))} />
    <Alcance id="voucher" etiquetaEstacion="Estación de venta" estaciones={opciones?.estaciones} empresas={opciones?.empresas} alcance={opciones?.alcance} estacion={filtro.estacion} empresa={filtro.empresa} onestacion={(v) => (filtro.estacion = v)} onempresa={(v) => (filtro.empresa = v)} />
  </div>

  {#snippet resumen()}
    {@const r = vista.datos!}
    <Cifras cifras={cifrasVoucher(r)} nota={r.cantidad ? null : 'No hay vouchers con estos parámetros.'} />
  {/snippet}

  {#snippet acciones()}
    <ReporteAlChat titulo="Cuadre de voucher" nombre={`cuadre_voucher_${compacto(filtro.desde ?? '')}.pdf`} archivo={() => fetchArchivo(ID, query!, 'pdf')} deshabilitado={!query} />
    <Boton variante={desdeChat ? 'normal' : 'principal'} icono="picture-as-pdf-outline" ocupado={generando} disabled={!query} onclick={generar}>Generar PDF</Boton>
  {/snippet}
</MarcoReporte>
