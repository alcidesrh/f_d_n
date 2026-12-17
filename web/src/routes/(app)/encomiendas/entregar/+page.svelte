<script lang="ts">
  /**
   * Entregar encomiendas: lo que se puede entregar en la estación (bajado
   * aquí, o en un bus que llega aquí). Se marcan las que retira una misma
   * persona y se entregan juntas: quién las retira y, si hay por cobrar, a
   * quién se facturan (cada una con su factura). Lo cobrado imprime sus
   * comprobantes en un solo trabajo.
   *
   * El lector marca la escaneada; cualquier otro texto busca en el servidor.
   */
  import { tick, untrack } from 'svelte'
  import { antiguedad, codigoAId, resumenEntrega } from '#lib/dominio/encomienda/reglas.ts'
  import type { ContextoEncomienda, FallidaEntrega, FilaEncomienda } from '#lib/dominio/encomienda/types.ts'
  import type { Cliente } from '#lib/dominio/venta/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { entregarEncomiendas, fetchContextoEncomienda, fetchEncomienda, fetchPendientesEntrega } from '#lib/encomienda/api.ts'
  import { monedaInicial, tipoPagoInicial } from '#lib/encomienda/cobro.ts'
  import { imprimirRecibos } from '#lib/impresion/encomienda.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import { errorVenta } from '#lib/venta/api.ts'

  let contexto = $state.raw<ContextoEncomienda | null>(null)
  let estacion = $state<number | null>(null)
  let filas = $state.raw<FilaEncomienda[]>([])
  let marcadas = $state<number[]>([])
  let busqueda = $state('')
  /** La búsqueda aplicada: la lista muestra solo lo que coincide. */
  let filtro = $state('')
  let cargando = $state(false)
  let enviando = $state(false)
  let error = $state('')
  let lectura = $state<{ ok: boolean; texto: string } | null>(null)
  let fallidas = $state.raw<FallidaEntrega[]>([])
  let receptor = $state.raw<Cliente | null>(null)
  let clienteFactura = $state.raw<Cliente | null>(null)
  let tipoPago = $state<number | null>(null)
  let moneda = $state<number | null>(null)
  let lector = $state<HTMLInputElement | null>(null)

  const estacionId = $derived(contexto?.estacion?.id ?? estacion)
  const estacionConsulta = $derived(contexto?.estacion ? null : estacion)
  const nombreEstacion = $derived(contexto?.estacion?.nombre ?? contexto?.estaciones.find((e) => e.id === estacion)?.nombre ?? null)
  const propio = $derived(acceso.estacionTrabajo?.departamento ?? null)
  const resumen = $derived(resumenEntrega(filas, marcadas))
  const todas = $derived(filas.length > 0 && filas.every((f) => marcadas.includes(f.id)))
  const unSoloDestinatario = $derived(resumen.destinatarios.length === 1 ? resumen.destinatarios[0]! : null)
  const reintentables = $derived(fallidas.filter((x) => x.facturacion && x.recuperable).map((x) => x.id))
  const contingencia = $derived(contexto?.permisos.sinFactura ? reintentables : [])

  /** Otras del mismo destinatario sin marcar, para que las retire de una vez. */
  const sugerencia = $derived.by(() => {
    const d = unSoloDestinatario
    if (!d) return null
    const ids = filas.filter((f) => f.destinatario.id === d.id && !marcadas.includes(f.id)).map((f) => f.id)
    return ids.length ? { nombre: d.nombre, ids } : null
  })

  const q = (centavos: number) => `Q ${(centavos / 100).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
  const espera = (f: FilaEncomienda) => {
    const n = antiguedad(f.creada)
    return n === 0 ? 'Recibida hoy' : n === 1 ? 'Recibida ayer' : `Hace ${n} días`
  }

  $effect(() => {
    fetchContextoEncomienda().then(
      (c) => {
        contexto = c
        tipoPago = tipoPagoInicial(c)
        moneda = monedaInicial(c)
      },
      (x) => (error = errorVenta(x)?.error ?? 'No se pudo cargar la estación.'),
    )
  })

  // Cambiar de estación recarga la lista.
  $effect(() => {
    void estacionId
    void estacionConsulta
    if (contexto) untrack(() => void cargar().then(() => lector?.focus()))
  })

  let pedido = 0
  async function cargar(silencioso = false) {
    const n = ++pedido
    if (!estacionId) {
      filas = []
      return
    }
    cargando = true
    error = ''
    try {
      const r = await fetchPendientesEntrega(estacionConsulta, filtro, silencioso)
      if (n !== pedido) return
      filas = r
      const vivas = new Set(r.map((f) => f.id))
      marcadas = marcadas.filter((id) => vivas.has(id))
    } catch (x) {
      if (n === pedido) error = errorVenta(x)?.error ?? 'No se pudo cargar lo que hay por entregar.'
    } finally {
      if (n === pedido) cargando = false
    }
  }

  /** Un código de la lista se marca (lector); cualquier otro texto filtra la lista en el servidor. */
  async function buscar() {
    const texto = busqueda.trim()
    const id = codigoAId(texto)
    const fila = id ? filas.find((f) => f.id === id) : undefined
    if (fila) {
      busqueda = ''
      const ya = marcadas.includes(fila.id)
      marcadas = ya ? marcadas.filter((x) => x !== fila.id) : [...marcadas, fila.id]
      lectura = { ok: true, texto: `${fila.codigo} ${ya ? 'desmarcada' : 'marcada'}, para ${fila.destinatario.nombre}.` }
      return
    }
    lectura = null
    filtro = texto
    await cargar()
    if (id && !filas.length) lectura = { ok: false, texto: `La ${String(id).padStart(8, '0')} no está por entregar aquí.` }
  }

  async function limpiar() {
    busqueda = ''
    filtro = ''
    lectura = null
    await cargar()
  }

  const alternar = (id: number) => (marcadas = marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id])

  async function entregar(ids: number[], sinFactura: boolean) {
    if (!ids.length) return
    const cobradas = filas.filter((f) => ids.includes(f.id) && f.porCobrar).map((f) => f.id)
    enviando = true
    try {
      const r = await entregarEncomiendas(ids, {
        receptor: receptor?.id ?? null,
        clienteFactura: clienteFactura?.id ?? null,
        tipoPago: cobradas.length ? tipoPago : null,
        moneda: cobradas.length ? moneda : null,
        sinFacturaElectronica: sinFactura,
      })
      fallidas = r.fallidas
      if (r.entregadas.length) {
        lectura = null
        avisos.exito(`${contar(r.entregadas.length, 'encomienda entregada', 'encomiendas entregadas')}.`)
        marcadas = marcadas.filter((id) => !r.entregadas.includes(id))
        if (!marcadas.length) {
          receptor = null
          clienteFactura = null
        }
        // Lo cobrado lleva su comprobante (la factura), todo en un solo trabajo de impresión.
        const imprimir = r.entregadas.filter((id) => cobradas.includes(id))
        if (imprimir.length) void Promise.all(imprimir.map((id) => fetchEncomienda(id))).then(imprimirRecibos).catch(() => avisos.error('No se pudieron imprimir los comprobantes.'))
      }
      await cargar(true)
      await tick()
      lector?.focus()
    } catch (x) {
      avisos.error(errorVenta(x)?.error ?? 'No se pudo entregar.')
    } finally {
      enviando = false
    }
  }
</script>

<svelte:head><title>Entregar encomiendas · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="letrero text-3xl font-bold">Entregar encomiendas</h1>
      <p class="text-sm text-tinta-2" aria-live="polite">
        {#if !estacionId}Elige la estación donde se entregan.{:else if cargando && !filas.length}Buscando…{:else}{filtro ? `${contar(filas.length, 'coincide', 'coinciden')} con «${filtro}»` : `${contar(filas.length, 'encomienda', 'encomiendas')} por entregar en ${nombreEstacion ?? 'la estación'}`}{/if}
      </p>
    </div>
    {#if contexto && !contexto.estacion}
      <label class="flex min-w-56 flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Estación</span>
        <EstacionSelect valor={estacion} estaciones={contexto.estaciones} {propio} vacio="Elige la estación" oncambio={(id) => (estacion = id)} />
      </label>
    {/if}
  </header>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="grid grid-cols-1 items-start gap-5 @5xl:grid-cols-[minmax(0,1fr)_24rem]">
    <section class="flex min-w-0 flex-col gap-3" aria-label="Por entregar">
      <form class="flex items-center gap-2" onsubmit={(x) => (x.preventDefault(), void buscar())}>
        <span class="relative flex-1">
          <Icono nombre="barcode-scanner" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
          <input bind:this={lector} class="{control} pl-9" placeholder="Escanea para marcar, o escribe un código, nombre o NIT y Enter" aria-label="Código, cliente o NIT" autocomplete="off" bind:value={busqueda} />
        </span>
        {#if filtro}<Boton variante="quieto" tam="sm" icono="close" onclick={limpiar}>Quitar la búsqueda</Boton>{/if}
        <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={() => cargar()}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
      </form>
      {#if lectura}<p class="text-sm {lectura.ok ? 'text-jade' : 'text-rojo'}" aria-live="polite">{lectura.texto}</p>{/if}

      {#if sugerencia}
        <div class="flex flex-wrap items-center gap-3 rounded-md border border-jade/40 bg-jade-suave px-3 py-2 text-sm">
          <Icono nombre="lightbulb-outline" tam={18} class="text-jade" />
          <span class="min-w-0 flex-1">{sugerencia.nombre} tiene {contar(sugerencia.ids.length, 'encomienda más', 'encomiendas más')} por retirar aquí.</span>
          <Boton variante="quieto" tam="sm" onclick={() => (marcadas = [...marcadas, ...sugerencia.ids])}>Marcarlas</Boton>
        </div>
      {/if}

      <div class="rounded-lg border border-linea bg-papel">
        {#if cargando && !filas.length}
          <div class="flex flex-col gap-2 p-3">{#each { length: 5 } as _, i (i)}<div class="h-14 animate-pulse rounded bg-realce"></div>{/each}</div>
        {:else if !estacionId}
          <p class="py-12 text-center text-sm text-tinta-2">Elige la estación para ver lo que hay por entregar.</p>
        {:else if !filas.length}
          <div class="flex flex-col items-center gap-2 py-12 text-tinta-2">
            <Icono nombre="inventory-2-outline" tam={32} class="text-tinta-3" />
            <p class="text-sm">{filtro ? 'Nada por entregar coincide con la búsqueda.' : 'No hay encomiendas por entregar aquí.'}</p>
          </div>
        {:else}
          <label class="flex items-center gap-2.5 border-b border-linea px-4 py-2 text-sm text-tinta-2">
            <input type="checkbox" class="size-4 accent-jade" checked={todas} indeterminate={marcadas.length > 0 && !todas} onchange={(x) => (marcadas = x.currentTarget.checked ? filas.map((f) => f.id) : [])} />
            Todas
          </label>
          <ul class="flex max-h-[min(40rem,68dvh)] flex-col overflow-y-auto">
            {#each filas as f (f.id)}
              {@const on = marcadas.includes(f.id)}
              <li class="border-b border-linea last:border-b-0">
                <label class="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors {on ? 'bg-jade-suave' : 'hover:bg-realce'}">
                  <input type="checkbox" class="size-4 accent-jade" checked={on} onchange={() => alternar(f.id)} />
                  <span class="min-w-0">
                    <span class="flex flex-wrap items-baseline gap-x-2">
                      <b class="font-semibold tabular-nums">{f.codigo}</b>
                      <span class="truncate font-medium">{f.destinatario.nombre}</span>
                      <span class="truncate text-xs text-tinta-3">de {f.remitente.nombre}</span>
                    </span>
                    <span class="block truncate text-xs text-tinta-3">Desde {f.origen.nombre}, {f.bultos} {f.bultos === 1 ? 'bulto' : 'bultos'}, {f.contenido}</span>
                  </span>
                  <span class="flex shrink-0 flex-col items-end gap-1 text-xs">
                    {#if f.estado === 'transito'}<span class="rounded-full bg-ambar-suave px-2 py-0.5 font-semibold text-ambar" title="Llega en un bus: se baja al entregarla">{f.salida?.bus ? `En el bus ${f.salida.bus}` : 'En camino'}</span>{/if}
                    {#if f.porCobrar}<span class="font-semibold text-tinta tabular-nums">Cobrar {f.total.texto}</span>{:else if f.modalidad === 'interna'}<span class="text-tinta-3">Interna</span>{/if}
                    <span class="text-tinta-3">{espera(f)}</span>
                  </span>
                </label>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </section>

    <!-- La entrega -->
    <aside class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-4 @5xl:sticky @5xl:top-4" aria-labelledby="en-entrega">
      <h2 id="en-entrega" class="text-lg font-semibold">La entrega</h2>
      {#if !resumen.cantidad}
        <p class="text-sm text-tinta-2">Marca las encomiendas que retira una misma persona. Se entregan juntas y cada por cobrar lleva su factura.</p>
      {:else}
        <p class="flex items-baseline gap-5">
          <span><span class="letrero text-3xl font-bold tabular-nums">{resumen.cantidad}</span> <span class="text-sm text-tinta-2">{resumen.cantidad === 1 ? 'encomienda' : 'encomiendas'}</span></span>
          <span><span class="letrero text-3xl font-bold tabular-nums">{resumen.bultos}</span> <span class="text-sm text-tinta-2">{resumen.bultos === 1 ? 'bulto' : 'bultos'}</span></span>
        </p>
        <div class="flex flex-col gap-1.5">
          <label for="en-receptor" class="text-sm font-medium text-tinta-2">La retira</label>
          <ClienteBuscador id="en-receptor" cliente={receptor} onelegir={(c) => (receptor = c)} placeholder={unSoloDestinatario ? `${unSoloDestinatario.nombre} (destinatario)` : 'El destinatario de cada una'} />
          {#if !receptor && resumen.destinatarios.length > 1}<p class="text-xs text-tinta-3">Si no eliges a nadie, cada una la retira su destinatario.</p>{/if}
        </div>
        {#if resumen.porCobrar}
          <div class="flex items-baseline justify-between gap-3 rounded-md bg-asfalto px-4 py-3 text-sobre-asfalto">
            <span class="text-sm">Por cobrar, {resumen.porCobrar}</span>
            <span class="letrero text-3xl font-bold text-ambar-asfalto tabular-nums">{q(resumen.cobrar)}</span>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="en-factura" class="text-sm font-medium text-tinta-2">Facturar a</label>
            <ClienteBuscador id="en-factura" cliente={clienteFactura} onelegir={(c) => (clienteFactura = c)} placeholder="Quien la retira" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Tipo de pago</span>
              <select class={seleccion} bind:value={tipoPago}>{#each contexto?.tiposPago ?? [] as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}</select>
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Moneda</span>
              <select class={seleccion} bind:value={moneda}>{#each contexto?.monedas ?? [] as m (m.id)}<option value={m.id}>{m.sigla}</option>{/each}</select>
            </label>
          </div>
        {/if}
        <Boton variante="principal" tam="lg" icono="handshake-outline" ocupado={enviando} disabled={!contexto?.permisos.entregar} onclick={() => entregar(marcadas, false)}>
          {resumen.porCobrar ? `Cobrar y entregar ${resumen.cantidad}` : `Entregar ${resumen.cantidad}`}
        </Boton>
        {#if !contexto?.permisos.entregar}<p class="text-xs text-tinta-3">Tu usuario no puede entregar encomiendas.</p>{/if}
      {/if}
    </aside>
  </div>
</div>

{#if fallidas.length}
  <Dialogo titulo="Algunas no se entregaron" ancho="md" bind:abierto={() => true, (v) => !v && !enviando && (fallidas = [])}>
    <ul class="flex flex-col gap-2 text-sm">
      {#each fallidas as f (f.id)}<li><b class="font-semibold tabular-nums">{f.codigo}</b>: {f.error}</li>{/each}
    </ul>
    {#if contingencia.length}
      <p class="mt-4 text-sm text-tinta-2">El certificador no respondió. Puedes reintentar o entregarlas en contingencia: se cobran ahora y la factura se certifica después.</p>
    {/if}
    {#snippet pie()}
      <Boton variante="quieto" disabled={enviando} onclick={() => (fallidas = [])}>Cerrar</Boton>
      {#if reintentables.length}<Boton variante="normal" ocupado={enviando} onclick={() => entregar(reintentables, false)}>Reintentar</Boton>{/if}
      {#if contingencia.length}<Boton variante="principal" ocupado={enviando} onclick={() => entregar(contingencia, true)}>Entregar en contingencia</Boton>{/if}
    {/snippet}
  </Dialogo>
{/if}
