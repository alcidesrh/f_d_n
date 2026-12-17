<script lang="ts">
  /**
   * Registrar una encomienda sin boleto, en el orden en que se atiende en el
   * mostrador: a dónde va (y por qué ruta y empresa), quién la manda y quién
   * la recibe, qué lleva, y cómo se paga. El precio sale al instante. A la
   * derecha, fija, la guía que se va armando con el total y el botón; al
   * registrar se imprimen el recibo, con el contrato que firma el remitente,
   * y una guía por bulto.
   */
  import { onDestroy, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { MODALIDADES, bultos, errorArticulos, limpiarArticulos } from '#lib/dominio/encomienda/reglas.ts'
  import type { ArticuloPedido, ContextoEncomienda, CotizacionEncomienda, DatosEncomienda, ModalidadEncomienda, RutaOpcion } from '#lib/dominio/encomienda/types.ts'
  import { nuevoToken } from '#lib/dominio/venta/modelo.ts'
  import type { Cliente, ErrorVenta } from '#lib/dominio/venta/types.ts'
  import ArticulosEditor from '#lib/encomienda/ArticulosEditor.svelte'
  import { cotizarEncomienda, fetchContextoEncomienda, fetchRutasEncomienda, registrarEncomienda } from '#lib/encomienda/api.ts'
  import { monedaInicial, tipoPagoInicial } from '#lib/encomienda/cobro.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirEncomienda, imprimirGuias, imprimirRecibo } from '#lib/impresion/encomienda.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import FalloFacturacion from '#lib/venta/FalloFacturacion.svelte'
  import { errorVenta } from '#lib/venta/api.ts'

  type Modalidad = Exclude<ModalidadEncomienda, 'con_boleto'>

  let contexto = $state.raw<ContextoEncomienda | null>(null)
  let errorCarga = $state('')
  let origen = $state<number | null>(null)
  let destino = $state<number | null>(null)
  let rutas = $state.raw<RutaOpcion[]>([])
  let rutaId = $state<number | null>(null)
  let cargandoRutas = $state(false)
  let empresaId = $state<number | null>(null)
  let remitente = $state.raw<Cliente | null>(null)
  let destinatario = $state.raw<Cliente | null>(null)
  let articulos = $state<ArticuloPedido[]>([])
  let observacion = $state('')
  let modalidad = $state<Modalidad>('pagada')
  let clienteFactura = $state.raw<Cliente | null>(null)
  let tipoPago = $state<number | null>(null)
  let moneda = $state<number | null>(null)
  let cotizacion = $state.raw<CotizacionEncomienda | null>(null)
  let cotizando = $state(false)
  let errorCotizacion = $state('')
  let intentado = $state(false)
  let registrando = $state(false)
  let fallo = $state.raw<ErrorVenta | null>(null)
  let registrada = $state.raw<DatosEncomienda | null>(null)
  /** La clave del registro: la misma en los reintentos, así no se registra dos veces. */
  let token = nuevoToken()

  const modalidades = $derived(MODALIDADES.filter((m) => m.valor !== 'con_boleto' && (m.valor !== 'interna' || contexto?.permisos.interna)).map((m) => ({ id: m.valor as Modalidad, nombre: m.etiqueta })))
  const ayudaModalidad = $derived(MODALIDADES.find((m) => m.valor === modalidad)?.ayuda ?? '')
  const destinos = $derived((contexto?.estaciones ?? []).filter((e) => e.id !== origen))
  const nombre = (id: number | null) => contexto?.estaciones.find((e) => e.id === id)?.nombre ?? null
  /** Las empresas que operan la ruta elegida; sin ruta, todas las de quien registra. */
  const empresas = $derived.by(() => {
    const todas = contexto?.empresas ?? []
    const deRuta = rutas.find((r) => r.id === rutaId)?.empresas ?? []
    return contexto?.empresa || !deRuta.length ? todas : todas.filter((e) => deRuta.some((x) => x.id === e.id))
  })
  const empresaFija = $derived(!!contexto?.empresa || empresas.length <= 1)

  async function iniciar() {
    errorCarga = ''
    try {
      const c = await fetchContextoEncomienda()
      contexto = c
      origen ??= c.estacion?.id ?? null
      empresaId ??= c.empresa?.id ?? (c.empresas.length === 1 ? (c.empresas[0]?.id ?? null) : null)
      tipoPago ??= tipoPagoInicial(c)
      moneda ??= monedaInicial(c)
    } catch (e) {
      errorCarga = textoDeError(e) || 'No se pudo cargar lo necesario para registrar.'
    }
  }
  $effect(() => {
    untrack(iniciar)
  })

  // Las rutas del origen al destino: si hay una sola, se elige.
  let pedidoRutas = 0
  $effect(() => {
    const o = origen
    const d = destino
    const n = ++pedidoRutas
    untrack(() => {
      rutas = []
      rutaId = null
      if (!o || !d) return
      cargandoRutas = true
      fetchRutasEncomienda(o, d).then(
        (r) => {
          if (n !== pedidoRutas) return
          rutas = r
          if (r.length === 1) rutaId = r[0]?.id ?? null
          cargandoRutas = false
        },
        () => n === pedidoRutas && ((rutas = []), (cargandoRutas = false)),
      )
    })
  })
  // La empresa sigue a la ruta: si la elegida no la opera, la que quede sola.
  $effect(() => {
    const lista = empresas
    untrack(() => {
      if (!lista.some((e) => e.id === empresaId)) empresaId = lista.length === 1 ? (lista[0]?.id ?? null) : (contexto?.empresa?.id ?? null)
    })
  })

  // El precio al instante, con una pausa mientras se escribe el peso.
  let espera: ReturnType<typeof setTimeout> | undefined
  let pedidoCotizacion = 0
  $effect(() => {
    const pedido = { origen, destino, articulos: $state.snapshot(articulos), modalidad }
    untrack(() => {
      clearTimeout(espera)
      errorCotizacion = ''
      if (!pedido.origen || !pedido.destino || errorArticulos(pedido.articulos)) {
        cotizacion = null
        return
      }
      espera = setTimeout(() => cotizar(pedido.origen, pedido.destino!, pedido.articulos, pedido.modalidad), 350)
    })
  })
  onDestroy(() => clearTimeout(espera))
  async function cotizar(o: number | null, d: number, a: ArticuloPedido[], m: Modalidad) {
    const n = ++pedidoCotizacion
    cotizando = true
    try {
      const c = await cotizarEncomienda({ origen: o, destino: d, articulos: limpiarArticulos(a), modalidad: m })
      if (n === pedidoCotizacion) cotizacion = c
    } catch (e) {
      if (n !== pedidoCotizacion) return
      cotizacion = null
      errorCotizacion = errorVenta(e)?.error ?? 'No se pudo calcular el precio.'
    } finally {
      if (n === pedidoCotizacion) cotizando = false
    }
  }

  /** Lo primero que falta para registrar, o null. */
  const faltante = $derived.by(() => {
    if (!origen) return 'Elige la estación de donde sale.'
    if (!destino) return 'Elige a dónde va.'
    if (!empresaId) return 'Elige la empresa que la lleva.'
    if (!remitente) return 'Elige quién la manda.'
    if (!destinatario) return 'Elige quién la recibe.'
    return errorArticulos(articulos) ?? (errorCotizacion || null)
  })

  async function registrar(sinFactura = false) {
    intentado = true
    if (faltante) return
    registrando = true
    try {
      const e = await registrarEncomienda({
        token,
        empresa: empresaId!,
        origen,
        destino: destino!,
        ruta: rutaId,
        remitente: remitente!.id,
        destinatario: destinatario!.id,
        modalidad,
        articulos: limpiarArticulos($state.snapshot(articulos)),
        observacion: observacion.trim() || null,
        tipoPago: modalidad === 'pagada' ? tipoPago : null,
        moneda: modalidad === 'pagada' ? moneda : null,
        clienteFactura: modalidad === 'pagada' ? (clienteFactura?.id ?? null) : null,
        sinFacturaElectronica: sinFactura,
      })
      fallo = null
      registrada = e
      void imprimirEncomienda(e).catch(() => avisos.error('No se pudieron imprimir el recibo y las guías.'))
    } catch (e) {
      const err = errorVenta(e)
      if (err?.codigo === 'facturacion') fallo = err
      else avisos.error(err?.error ?? (textoDeError(e) || 'No se pudo registrar la encomienda.'))
    } finally {
      registrando = false
    }
  }

  /** Lista para la siguiente: se conservan el origen, la empresa y la forma de pago. */
  function nueva() {
    registrada = null
    token = nuevoToken()
    destino = null
    remitente = null
    destinatario = null
    clienteFactura = null
    articulos = []
    observacion = ''
    cotizacion = null
    intentado = false
  }
  function intercambiar() {
    ;[remitente, destinatario] = [destinatario, remitente]
  }
  const totalTexto = $derived(cotizando ? '…' : (cotizacion?.total.texto ?? '—'))
  const etiquetaTotal = $derived(modalidad === 'por_cobrar' ? 'Por cobrar al entregar' : modalidad === 'interna' ? 'Sin cobro' : 'Total a cobrar')
</script>

<svelte:head><title>Registrar encomienda · Fuentes del Norte</title></svelte:head>

{#snippet paso(n: number, titulo: string)}
  <h2 class="flex items-baseline gap-3 text-lg font-semibold"><span class="letrero text-2xl font-bold text-jade">{n}</span>{titulo}</h2>
{/snippet}

<div class="@container mx-auto flex w-full max-w-[90rem] flex-col gap-5 px-4 pt-5 pb-10 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Registrar encomienda</h1>
      <p class="text-sm text-tinta-2">{contexto?.estacion ? `Se recibe en ${contexto.estacion.nombre}.` : 'Elige la estación donde se recibe.'}</p>
    </div>
    <Boton variante="quieto" tam="sm" icono="arrow-back" href={enlace('encomiendas') ?? undefined}>Encomiendas</Boton>
  </header>

  {#if errorCarga}
    <div class="flex flex-wrap items-center gap-3 rounded-md bg-rojo-suave p-3 text-rojo"><span class="flex-1">{errorCarga}</span><Boton tam="sm" onclick={iniciar}>Reintentar</Boton></div>
  {/if}

  <div class="grid items-start gap-6 @5xl:grid-cols-[minmax(0,1fr)_24rem]">
    <div class="flex min-w-0 flex-col gap-8">
      <section class="flex flex-col gap-4" aria-label="Viaje">
        {@render paso(1, 'A dónde va')}
        <div class="grid gap-3 @2xl:grid-cols-2">
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Sale de</span>
            {#if contexto?.estacion}
              <span class="flex h-10 items-center rounded-md bg-realce px-3">{contexto.estacion.nombre}</span>
            {:else}
              <EstacionSelect valor={origen} estaciones={contexto?.estaciones ?? []} vacio="Elegir la estación" oncambio={(id) => (origen = id)} />
            {/if}
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Va a</span>
            <EstacionSelect valor={destino} estaciones={destinos} propio={contexto?.estacion?.departamento ?? null} vacio="Elegir el destino" oncambio={(id) => (destino = id)} />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Por la ruta</span>
            <select class={seleccion} disabled={!rutas.length} value={rutaId ?? ''} onchange={(e) => (rutaId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
              <option value="">{cargandoRutas ? 'Buscando rutas…' : origen && destino ? (rutas.length ? 'Sin elegir' : 'Ninguna directa, irá con transbordo') : 'Elige primero el destino'}</option>
              {#each rutas as r (r.id)}<option value={r.id}>{r.nombre}</option>{/each}
            </select>
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">La lleva</span>
            <select class={seleccion} disabled={empresaFija} value={empresaId ?? ''} onchange={(e) => (empresaId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
              {#if !empresaId}<option value="">Elegir la empresa</option>{/if}
              {#each empresas as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
            </select>
          </label>
        </div>
      </section>

      <section class="flex flex-col gap-4" aria-label="Clientes">
        {@render paso(2, 'Quién la manda y quién la recibe')}
        <div class="grid items-start gap-3 @2xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div class="flex flex-col gap-1.5">
            <label for="enc-remitente" class="text-sm font-medium text-tinta-2">La manda</label>
            <ClienteBuscador id="enc-remitente" cliente={remitente} onelegir={(c) => (remitente = c)} />
          </div>
          <button type="button" class="grid size-10 place-items-center self-end justify-self-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={!remitente && !destinatario} aria-label="Intercambiar quién la manda y quién la recibe" title="Intercambiar" onclick={intercambiar}><Icono nombre="swap-horiz" class="rotate-90 @2xl:rotate-0" /></button>
          <div class="flex flex-col gap-1.5">
            <label for="enc-destinatario" class="text-sm font-medium text-tinta-2">La recibe</label>
            <ClienteBuscador id="enc-destinatario" cliente={destinatario} onelegir={(c) => (destinatario = c)} />
            {#if destinatario && !destinatario.telefono}<span class="text-xs text-ambar">No tiene teléfono: regístralo para avisarle cuando llegue.</span>{/if}
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-4" aria-label="Artículos">
        {@render paso(3, 'Qué lleva')}
        <ArticulosEditor bind:articulos especiales={contexto?.especiales ?? []} {cotizacion} porCobrar={modalidad === 'por_cobrar'} {intentado} />
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Observación</span>
          <input class={control} maxlength="255" placeholder="P. ej. frágil, entregar solo con DPI" bind:value={observacion} />
        </label>
      </section>
    </div>

    <!-- La guía que se va armando -->
    <aside class="flex flex-col gap-4 @5xl:sticky @5xl:top-4" aria-label="Cobro">
      {@render paso(4, 'Cómo se paga')}
      <Segmentado opciones={modalidades} valor={modalidad} etiqueta="Cómo se paga" class="w-full [&>button]:flex-1" onelegir={(m) => (modalidad = m)} />
      <p class="-mt-2 text-sm text-tinta-2">{ayudaModalidad}.</p>

      <div class="flex flex-col overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto">
        <div class="flex flex-col gap-1 border-b border-white/10 px-4 py-3">
          <span class="letrero text-xl font-bold">{nombre(origen) ?? '—'} → {nombre(destino) ?? '—'}</span>
          <span class="text-sm opacity-75">{remitente?.nombreCompleto ?? 'Sin remitente'} para {destinatario?.nombreCompleto ?? 'sin destinatario'}</span>
        </div>
        <dl class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 text-sm">
          <dt class="opacity-75">Bultos</dt><dd class="text-right tabular-nums">{cotizacion?.bultos ?? bultos(articulos)}</dd>
          {#if cotizacion && cotizacion.descuento.centavos > 0}
            <dt class="opacity-75">Subtotal</dt><dd class="text-right tabular-nums">{cotizacion.subtotal.texto}</dd>
            <dt class="opacity-75">Descuento del {cotizacion.porcentajeDescuento} %</dt><dd class="text-right tabular-nums">−{cotizacion.descuento.texto}</dd>
          {/if}
        </dl>
        <div class="flex items-baseline justify-between gap-3 border-t border-white/10 px-4 py-3">
          <span class="text-sm">{etiquetaTotal}</span>
          <span class="letrero text-4xl font-bold tabular-nums {modalidad === 'interna' ? 'line-through opacity-50' : modalidad === 'por_cobrar' ? 'text-ambar-asfalto' : 'text-jade-asfalto'}">{totalTexto}</span>
        </div>
      </div>
      {#if errorCotizacion}<p class="rounded-md bg-ambar-suave p-3 text-sm">{errorCotizacion}</p>{/if}

      {#if modalidad === 'pagada'}
        <div class="flex flex-col gap-1.5">
          <label for="enc-factura" class="text-sm font-medium text-tinta-2">Facturar a</label>
          <ClienteBuscador id="enc-factura" cliente={clienteFactura} onelegir={(c) => (clienteFactura = c)} placeholder={remitente ? `${remitente.nombreCompleto} (quien la manda)` : 'Quien la manda'} />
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

      {#if intentado && faltante}<p class="rounded-md bg-realce p-3 text-sm" aria-live="polite">{faltante}</p>{/if}
      <Boton variante="principal" tam="lg" icono="package-2-outline" class="w-full" ocupado={registrando} disabled={!contexto?.permisos.registrar} onclick={() => registrar(false)}>Registrar encomienda</Boton>
      {#if contexto && !contexto.permisos.registrar}<p class="text-sm text-tinta-2">Tu usuario no puede registrar encomiendas.</p>{/if}
    </aside>
  </div>
</div>

{#if fallo}
  <FalloFacturacion {fallo} ocupado={registrando} consecuencia="La encomienda no quedó registrada." oncancelar={() => (fallo = null)} onreintentar={(sin) => registrar(sin)} />
{/if}

{#if registrada}
  {@const r = registrada}
  <Dialogo titulo="Encomienda {r.codigo} registrada" ancho="sm" bind:abierto={() => true, (v) => !v && nueva()}>
    <div class="flex flex-col gap-3">
      <div class="flex items-baseline justify-between gap-3">
        <span class="letrero text-2xl font-bold">{r.origen.nombre} → {r.destino.nombre}</span>
        <span class="text-lg tabular-nums">{r.modalidad === 'interna' ? 'Sin cobro' : `${r.porCobrar ? 'Por cobrar ' : ''}${r.total.texto}`}</span>
      </div>
      {#if r.contingencia}<p class="rounded-md bg-ambar-suave p-3 text-sm">Quedó sin factura electrónica por ahora: se certifica después.</p>{/if}
      <p class="text-sm text-tinta-2">Se imprimieron el recibo para que lo firme quien la manda y {r.bultos === 1 ? 'la guía para pegar en el bulto' : `las ${r.bultos} guías para pegar en los bultos`}.</p>
    </div>
    {#snippet pie()}
      <Boton variante="quieto" icono="receipt-long-outline" onclick={() => imprimirRecibo(r)}>Recibo</Boton>
      <Boton variante="quieto" icono="label-outline" onclick={() => imprimirGuias(r)}>Guías</Boton>
      <Boton variante="principal" onclick={nueva}>Registrar otra</Boton>
    {/snippet}
  </Dialogo>
{/if}
