<script lang="ts">
  /**
   * Los reportes de encomiendas con parámetros de formulario (ADR-035):
   * cuadre, detalle de factura, detalle general, guías internas y pendientes
   * de entregar. Qué pide cada uno está en `REPORTES_ENCOMIENDA`. Permisos:
   * `reporte.encomiendas` (caja) o `encomienda.ver`.
   */
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cifrasEncomienda, encomiendaQuery, errorEncomienda, esReporteEncomienda, filtroEncomiendaInicial, nombreArchivo, REPORTES_ENCOMIENDA, type FiltroEncomienda, type ReporteEncomiendaFormulario } from '#lib/dominio/reporte/encomienda.ts'
  import type { FormatoReporte, OpcionesReporteEncomienda } from '#lib/dominio/reporte/tipos.ts'
  import Alcance from '#lib/reporte/Alcance.svelte'
  import Cifras from '#lib/reporte/Cifras.svelte'
  import Fechas from '#lib/reporte/Fechas.svelte'
  import MarcoReporte from '#lib/reporte/MarcoReporte.svelte'
  import { fetchArchivoEncomienda, fetchOpcionesEncomienda, fetchResumenEncomienda } from '#lib/reporte/api.ts'
  import { entregarReporte } from '#lib/reporte/entregar.ts'
  import { VistaPrevia } from '#lib/reporte/vista.svelte.ts'
  import Pendiente from '#lib/shell/Pendiente.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'

  const id = $derived(page.params.tipo ?? '')
  const tipo = $derived(esReporteEncomienda(id) ? id : null)
  const cfg = $derived(tipo ? REPORTES_ENCOMIENDA[tipo] : null)

  let opciones = $state.raw<OpcionesReporteEncomienda | null>(null)
  let filtro = $state<FiltroEncomienda>({ desde: null, hasta: null, estacion: null, empresa: null, origen: null, destino: null, soloFacturado: false, soloPorCobrar: false })
  let fallo = $state<string | null>(null)
  let generando = $state<FormatoReporte | null>(null)

  // La clave lleva el reporte: dos reportes pueden pedir la misma query.
  const vista = new VistaPrevia((clave) => {
    const i = clave.indexOf('?')
    return fetchResumenEncomienda(clave.slice(0, i) as ReporteEncomiendaFormulario, clave.slice(i + 1))
  })
  const sinPermiso = $derived(opciones && cfg?.caja && !opciones.caja ? 'Este reporte de caja pide el permiso de reportes de encomiendas.' : null)
  const problema = $derived(fallo ?? sinPermiso ?? (opciones && cfg ? errorEncomienda(cfg, filtro) : null))
  const query = $derived(opciones && cfg && !sinPermiso ? encomiendaQuery(cfg, filtro) : null)
  const usa = (campo: 'estacion' | 'empresa' | 'origen' | 'destino' | 'casillas') => cfg?.campos.includes(campo) ?? false

  // La misma pantalla sirve a los cinco reportes: al cambiar de uno a otro, parámetros nuevos.
  $effect(() => {
    if (!tipo) return
    untrack(() => (vista.consultar(null), cargarOpciones()))
  })
  $effect(() => {
    const clave = query === null ? null : `${tipo}?${query}`
    untrack(() => vista.consultar(clave))
  })
  $effect(() => () => vista.detener())

  async function cargarOpciones() {
    fallo = null
    try {
      opciones ??= await fetchOpcionesEncomienda()
      filtro = filtroEncomiendaInicial(opciones)
    } catch (e) {
      fallo = textoDeError(e) || 'No se pudieron cargar las opciones del reporte.'
    }
  }

  async function generar(formato: FormatoReporte) {
    if (!query || !opciones || !tipo) return
    generando = formato
    await entregarReporte(() => fetchArchivoEncomienda(tipo, query!, formato), formato, nombreArchivo(tipo, filtro, opciones.hoy))
    generando = null
  }
</script>

{#if cfg && tipo}
  <MarcoReporte
    titulo={cfg.titulo}
    descripcion={cfg.descripcion}
    {problema}
    cargando={vista.cargando}
    error={vista.error}
    listo={!!vista.datos}
    onreintentar={() => vista.reintentar()}
    nota={cfg.formatos.includes('xlsx') ? 'El PDF se abre en una pestaña nueva; el Excel se descarga.' : undefined}>
    <div class="grid grid-cols-1 gap-4 @lg:grid-cols-2">
      {#if cfg.fechas}
        {#key tipo}
          <Fechas id="enc-{tipo}" etiqueta={cfg.etiquetaFecha ?? 'Fecha'} rango={cfg.fechas === 'rango'} desde={filtro.desde} hasta={filtro.hasta} oncambio={(d, h) => ((filtro.desde = d), (filtro.hasta = h))} />
        {/key}
      {/if}
      <Alcance
        id="enc-{tipo}"
        conEstacion={usa('estacion')}
        conEmpresa={usa('empresa')}
        etiquetaEstacion={cfg.etiquetaEstacion}
        estaciones={opciones?.estaciones}
        empresas={opciones?.empresas}
        alcance={opciones?.alcance}
        estacion={filtro.estacion}
        empresa={filtro.empresa}
        onestacion={(v) => (filtro.estacion = v)}
        onempresa={(v) => (filtro.empresa = v)} />
      {#if usa('origen')}
        <Campo etiqueta="Estación de origen" para="enc-origen">
          <EstacionSelect id="enc-origen" valor={filtro.origen} estaciones={opciones?.enclaves ?? []} vacio="Todos los orígenes" oncambio={(v) => (filtro.origen = v)} />
        </Campo>
      {/if}
      {#if usa('destino')}
        <Campo etiqueta="Estación de destino" para="enc-destino">
          <EstacionSelect id="enc-destino" valor={filtro.destino} estaciones={opciones?.enclaves ?? []} vacio="Todos los destinos" oncambio={(v) => (filtro.destino = v)} />
        </Campo>
      {/if}
      {#if usa('casillas')}
        <div class="flex flex-col gap-3 @lg:col-span-2 @lg:flex-row @lg:gap-8">
          <Interruptor activo={filtro.soloFacturado} oncambio={(v) => (filtro.soloFacturado = v)}>Solo las pagadas al recibir</Interruptor>
          <Interruptor activo={filtro.soloPorCobrar} oncambio={(v) => (filtro.soloPorCobrar = v)}>Solo las por cobrar</Interruptor>
        </div>
      {/if}
    </div>

    {#snippet resumen()}
      <Cifras cifras={cifrasEncomienda(tipo!, vista.datos!)} />
    {/snippet}

    {#snippet acciones()}
      {#if cfg.formatos.includes('xlsx')}
        <Boton icono="table-chart-outline" ocupado={generando === 'xlsx'} disabled={!query || !!generando} onclick={() => generar('xlsx')}>Descargar Excel</Boton>
      {/if}
      <Boton variante="principal" icono="picture-as-pdf-outline" ocupado={generando === 'pdf'} disabled={!query || !!generando} onclick={() => generar('pdf')}>Generar PDF</Boton>
    {/snippet}
  </MarcoReporte>
{:else}
  <Pendiente />
{/if}
