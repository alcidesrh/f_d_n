<script lang="ts">
  /**
   * Manifiesto de carga de encomiendas (ADR-035): lo que lleva una salida en
   * bodega, por destino (todos o uno), con el importe y el espacio para la
   * firma de entrega. El mismo PDF sale de «Manifiesto» en Procesar por
   * salida. Permiso `encomienda.ver` o `reporte.encomiendas`.
   */
  import { onMount, untrack } from 'svelte'
  import { cifrasEncomienda } from '#lib/dominio/reporte/encomienda.ts'
  import { aQuery } from '#lib/dominio/reporte/filtro.ts'
  import type { OpcionesReporteEncomienda } from '#lib/dominio/reporte/tipos.ts'
  import Cifras from '#lib/reporte/Cifras.svelte'
  import MarcoReporte from '#lib/reporte/MarcoReporte.svelte'
  import SalidaDelDia from '#lib/reporte/SalidaDelDia.svelte'
  import { fetchArchivoEncomienda, fetchOpcionesEncomienda, fetchResumenEncomienda } from '#lib/reporte/api.ts'
  import { entregarReporte } from '#lib/reporte/entregar.ts'
  import { VistaPrevia } from '#lib/reporte/vista.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'

  let opciones = $state.raw<OpcionesReporteEncomienda | null>(null)
  let salida = $state<number | null>(null)
  let destino = $state<number | null>(null)
  let generando = $state(false)

  const vista = new VistaPrevia((q) => fetchResumenEncomienda('manifiesto', q))
  const query = $derived(salida ? aQuery({ salida, destino }) : null)

  $effect(() => {
    const q = query
    untrack(() => vista.consultar(q))
  })
  $effect(() => () => vista.detener())

  onMount(() => {
    // Sin las estaciones, el destino queda en «Todos»: el manifiesto sale igual.
    fetchOpcionesEncomienda().then((o) => (opciones = o), () => {})
  })

  async function generar() {
    if (!query) return
    generando = true
    await entregarReporte(() => fetchArchivoEncomienda('manifiesto', query!, 'pdf'), 'pdf', `manifiesto_encomiendas_${salida}`)
    generando = false
  }
</script>

<MarcoReporte titulo="Manifiesto de encomiendas" descripcion="Lo que lleva la salida en bodega, por destino, para entregarlo al piloto." cargando={vista.cargando} error={vista.error} listo={!!vista.datos} onreintentar={() => vista.reintentar()} vacio="Elige la salida para ver cuánto lleva.">
  <SalidaDelDia id="manifiesto-enc-salida" {salida} onelegir={(id) => (salida = id)} />
  <Campo etiqueta="Estación de destino" para="manifiesto-enc-destino" ayuda="Opcional: solo lo que va a esa estación.">
    <EstacionSelect id="manifiesto-enc-destino" valor={destino} estaciones={opciones?.enclaves ?? []} vacio="Todos los destinos" oncambio={(v) => (destino = v)} />
  </Campo>

  {#snippet resumen()}
    {@const r = vista.datos!}
    <Cifras cifras={cifrasEncomienda('manifiesto', r)} nota={r.cantidad ? null : `La salida no lleva encomiendas${destino ? ' para ese destino' : ''}.`} />
  {/snippet}

  {#snippet acciones()}
    <Boton variante="principal" icono="picture-as-pdf-outline" ocupado={generando} disabled={!query} onclick={generar}>Generar PDF</Boton>
  {/snippet}
</MarcoReporte>
