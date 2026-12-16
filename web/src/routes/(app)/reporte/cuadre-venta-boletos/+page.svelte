<script lang="ts">
  /**
   * Cuadre de venta de boletos: el cierre de caja de un día, por usuario,
   * por bus y salida, con los prepagados, las ventas con tarjeta y los
   * anulados (PDF). Permiso `reporte.ventas`.
   */
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cifrasCuadre, cuadreQuery, cuadreInicial, errorCuadre, seccionesCuadre, type FiltroCuadre } from '#lib/dominio/reporte/filtro.ts'
  import type { OpcionesReporte, ResumenCuadre } from '#lib/dominio/reporte/tipos.ts'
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
  import { seleccion } from '#lib/ui/estilos.ts'

  const ID = 'cuadre-venta-boletos'
  /** Llegó desde una conversación del chat para adjuntarlo allí. */
  const desdeChat = $derived(page.url.searchParams.has('chat'))
  let opciones = $state.raw<OpcionesReporte | null>(null)
  let filtro = $state<FiltroCuadre>({ fecha: null, estacion: null, empresa: null, moneda: null })
  let fallo = $state<string | null>(null)
  let generando = $state(false)

  const vista = new VistaPrevia((q) => fetchResumen<ResumenCuadre>(ID, q))
  const query = $derived(opciones ? cuadreQuery(filtro) : null)
  const problema = $derived(fallo ?? (opciones ? errorCuadre(filtro) : null))

  $effect(() => {
    const q = query
    untrack(() => vista.consultar(q))
  })
  $effect(() => () => vista.detener())

  onMount(async () => {
    try {
      opciones = await fetchOpciones()
      filtro = cuadreInicial(opciones)
    } catch (e) {
      fallo = textoDeError(e) || 'No se pudieron cargar las opciones del reporte.'
    }
  })

  async function generar() {
    if (!query) return
    generando = true
    await entregarReporte(() => fetchArchivo(ID, query!, 'pdf'), 'pdf', `cuadre_venta_boletos_${filtro.moneda}`)
    generando = false
  }
</script>

<MarcoReporte titulo="Cuadre de venta de boletos" descripcion="El cierre de caja del día: qué vendió cada usuario y cuánto se recibió, anuló y facturó." {problema} cargando={vista.cargando} error={vista.error} listo={!!vista.datos} onreintentar={() => vista.reintentar()}>
  <div class="grid grid-cols-1 gap-4 @lg:grid-cols-2">
    <Fechas id="cuadre-fecha" etiqueta="Fecha de venta" rango={false} desde={filtro.fecha} oncambio={(d) => (filtro.fecha = d)} />
    <Campo etiqueta="Moneda" para="cuadre-moneda">
      <select id="cuadre-moneda" class={seleccion} value={filtro.moneda ?? ''} onchange={(e) => (filtro.moneda = e.currentTarget.value || null)}>
        {#if !filtro.moneda}<option value="">Elige la moneda</option>{/if}
        {#each opciones?.monedas ?? [] as m (m.sigla)}<option value={m.sigla}>{m.sigla}, {m.nombre}</option>{/each}
      </select>
    </Campo>
    <Alcance id="cuadre" etiquetaEstacion="Estación de venta" estaciones={opciones?.estaciones} empresas={opciones?.empresas} alcance={opciones?.alcance} estacion={filtro.estacion} empresa={filtro.empresa} onestacion={(v) => (filtro.estacion = v)} onempresa={(v) => (filtro.empresa = v)} />
  </div>

  {#snippet resumen()}
    {@const r = vista.datos!}
    <Cifras cifras={cifrasCuadre(r)} etiquetas={r.boletos ? seccionesCuadre(r) : []} nota={r.boletos ? null : 'No hay ventas con estos parámetros: el reporte saldrá con las secciones vacías.'} />
  {/snippet}

  {#snippet acciones()}
    <ReporteAlChat titulo="Cuadre de venta de boletos" nombre={`cuadre_venta_boletos_${filtro.moneda}.pdf`} archivo={() => fetchArchivo(ID, query!, 'pdf')} deshabilitado={!query} />
    <Boton variante={desdeChat ? 'normal' : 'principal'} icono="picture-as-pdf-outline" ocupado={generando} disabled={!query} onclick={generar}>Generar PDF</Boton>
  {/snippet}
</MarcoReporte>
