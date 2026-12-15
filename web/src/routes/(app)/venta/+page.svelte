<script lang="ts">
  /**
   * Venta de boletos en taquilla y agencias (ADR-021). A la izquierda, el
   * tablero de salidas del día con sus filtros; a la derecha, el boleto que
   * se va armando: quién paga, el croquis de la salida abierta con la
   * ocupación en vivo, los asientos elegidos y el cobro. Lo elegido se
   * conserva al cambiar de salida o de día: al cobrar sale una venta por
   * salida, cada una con su factura y su ticket.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onMount, tick, untrack } from 'svelte'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import CancelarDialogo from '#lib/boleto/CancelarDialogo.svelte'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import Leyenda from '#lib/croquis/Leyenda.svelte'
  import type { BoletoACancelar } from '#lib/dominio/boleto/types.ts'
  import type { AsientoCroquis, EstadoAsiento } from '#lib/dominio/croquis/types.ts'
  import { conteosPorEstado, horaViaje } from '#lib/dominio/venta/modelo.ts'
  import type { Comprobante, SalidaResumen } from '#lib/dominio/venta/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { imprimirTicket, ticketsPorAsiento } from '#lib/impresion/ticket.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import CobroDialogo from '#lib/venta/CobroDialogo.svelte'
  import DetalleAsiento from '#lib/venta/DetalleAsiento.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import FalloFacturacion from '#lib/venta/FalloFacturacion.svelte'
  import SalidasTablero from '#lib/venta/SalidasTablero.svelte'
  import VentaHecha from '#lib/venta/VentaHecha.svelte'
  import { fechaCorta, venta, type OpcionesCobro } from '#lib/venta/estado.svelte.ts'

  const v = venta()
  const ctx = $derived(v.contexto)

  let cobro = $state<{ cortesia: boolean } | null>(null)
  let ultimas: OpcionesCobro | null = null
  let anular = $state<number[]>([])
  let cancelar = $state.raw<BoletoACancelar | null>(null)
  let inspeccion = $state.raw<{ salida: number; asiento: number; ancla: HTMLElement } | null>(null)
  let confirmandoReasignacion = $state(false)
  let verAnteriores = $state(false)
  let ahora = $state(Date.now())
  let grilla: HTMLElement | undefined = $state()
  let boleto: HTMLElement | undefined = $state()

  const puedeCrearTarifa = $derived(acceso.puedeRecurso('BoletoTarifa', 'editar'))
  const conCortesia = $derived(!!ctx && (ctx.permisos.cortesia || ctx.canal === 'estacion'))
  const etiquetaCobro = $derived(ctx?.canal === 'agencia' ? 'Vender' : 'Cobrar')

  // Hoy solo se ven las salidas que aún no salen; cualquier otro día, todas.
  const horaInicio = (r: SalidaResumen) => new Date(r.viaje?.sube.hora ?? r.salidaEstacion ?? r.salida).getTime()
  const anteriores = $derived(v.esHoy ? v.salidasVisibles.filter((r) => horaInicio(r) < ahora) : [])
  const mostradas = $derived(v.esHoy && !verAnteriores ? v.salidasVisibles.filter((r) => horaInicio(r) >= ahora) : v.salidasVisibles)

  const LEYENDA: EstadoAsiento[] = ['disponible', 'ocupado', 'ocupado-web', 'ocupado-agencia', 'reservado', 'cortesia', 'voucher']
  const conteos = $derived.by(() => {
    const n = conteosPorEstado(v.detalle?.croquis ?? [], v.estadoAsiento)
    const recomendados = Object.entries(n).reduce((t, [e, k]) => (e.startsWith('recomendado-') ? t + (k ?? 0) : t), 0)
    return { ...n, disponible: (n.disponible ?? 0) + recomendados }
  })

  const elegidos = $derived(
    v.grupos.map((g) => {
      const precios = new Map(g.cotizacion?.asientos.map((a) => [a.asiento, a.precio.texto]))
      return {
        clave: g.clave,
        abierta: g.clave === v.claveActual,
        ruta: g.ruta,
        fecha: fechaCorta(g.fecha),
        lineas: g.asientos
          .map((asiento) => ({ asiento, numero: g.numeros[asiento] ?? asiento, precio: precios.get(asiento) ?? '…', pasajero: g.pasajeros[asiento] ?? null }))
          .sort((a, b) => a.numero - b.numero),
      }
    }),
  )
  const numeroDe = (asiento: number) => v.asientosCroquis.find((a) => a.id === asiento)?.numero ?? asiento
  const salidaAbierta = $derived(v.detalle ? (v.salidas.find((s) => s.id === v.salidaId) ?? v.detalle) : null)
  const paradaDe = (id: number | null) => v.detalle?.paradas.find((p) => p.id === id) ?? null

  function etiquetaDia(delta: number) {
    const [y, m, d] = v.fecha.split('-').map(Number)
    const dia = new Date(y!, m! - 1, d! + delta)
    const hoy = new Date()
    const dif = Math.round((dia.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86_400_000)
    const corto = new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short' }).format(dia)
    if (delta !== 0) return dif === -1 ? 'Ayer' : dif === 0 ? 'Hoy' : dif === 1 ? 'Mañana' : corto
    return dif === 0 ? `Hoy, ${corto}` : dif === 1 ? `Mañana, ${corto}` : dif === -1 ? `Ayer, ${corto}` : corto
  }

  function moverDia(delta: number) {
    verAnteriores = false
    v.moverDia(delta)
  }
  function fijarFecha(valor: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return
    verAnteriores = false
    v.fecha = valor
    void v.cargarSalidas()
  }

  // En una columna (teléfono), al elegir una salida se baja hasta su croquis.
  const apilado = () => !!grilla && getComputedStyle(grilla).gridTemplateColumns.trim().split(/\s+/).length === 1
  async function elegirSalida(id: number) {
    const bajar = apilado()
    await v.elegirSalida(id)
    if (bajar && v.detalle) {
      await tick()
      boleto?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }
  }

  function crearTarifa(s: SalidaResumen) {
    const trayecto = s.viaje?.trayecto
    if (trayecto == null) return
    const href = enlace('entity-form', { entity: 'BoletoTarifa' }, { trayecto: String(trayecto), ...(s.empresa ? { empresa: String(s.empresa.id) } : {}), ...(s.bus?.claseId != null ? { busClase: String(s.bus.claseId) } : {}) })
    if (href) void goto(href)
  }

  function inspeccionar(a: AsientoCroquis, ancla: HTMLElement) {
    if (v.salidaId && a.id != null) inspeccion = { salida: v.salidaId, asiento: a.id, ancla }
  }

  // Llegó desde un asiento relacionado (?asiento=): se abre su detalle cuando entra el croquis.
  $effect(() => {
    const id = v.asientoPorAbrir
    if (id === null || !v.detalle || v.cargandoDetalle || !v.salidaId) return
    v.asientoPorAbrir = null
    void tick().then(() => {
      const boton = boleto?.querySelector<HTMLElement>(`[data-asiento="${id}"]`)
      if (!boton) return
      boton.scrollIntoView({ block: 'center' })
      if (v.salidaId) inspeccion = { salida: v.salidaId, asiento: id, ancla: boton }
    })
  })

  function abrirCobro(cortesia: boolean) {
    if (v.puedeVender) cobro = { cortesia }
  }
  async function confirmar(opciones: OpcionesCobro) {
    ultimas = opciones
    const hechos = await v.vender(opciones)
    cobro = null
    void imprimir(hechos, opciones.imprimirPorSeparado)
  }
  async function reintentar(sinFactura: boolean) {
    if (!ultimas) return
    void imprimir(await v.vender({ ...ultimas, sinFacturaElectronica: sinFactura }), ultimas.imprimirPorSeparado)
  }
  async function imprimir(comprobantes: Comprobante[], porSeparado = false) {
    for (const c of comprobantes) for (const t of porSeparado ? ticketsPorAsiento(c) : [c]) await imprimirTicket(t)
  }
  const consecuenciaFallo = $derived.by(() => {
    const n = v.comprobantes.length
    if (!n) return undefined
    return `${n === 1 ? 'La venta anterior sí quedó registrada' : `Las ${n} ventas anteriores sí quedaron registradas`}; esta no, y sus asientos siguen libres.`
  })

  async function reasignar() {
    confirmandoReasignacion = false
    const c = await v.reasignar()
    if (c) void imprimirTicket(c)
  }

  // Desde el calendario (fecha, salida) o desde un asiento de otra salida (además sube, baja y asiento).
  async function abrirPedido(q: URLSearchParams) {
    const entero = (k: string) => {
      const n = Number(q.get(k) ?? 0)
      return Number.isInteger(n) && n > 0 ? n : null
    }
    const fecha = q.get('fecha') ?? ''
    const salida = entero('salida')
    const [sube, baja, asiento] = [entero('sube'), entero('baja'), entero('asiento')]
    const reasignarIds = (q.get('reasignar') ?? '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0)
    if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) v.fecha = fecha
    await (iniciando ??= v.contexto ? Promise.resolve() : v.iniciar())
    if (fecha || salida || reasignarIds.length) await goto('/venta', { replace: true, shallow: true })
    if (salida) {
      // Sin el filtro de empresa (ni el de taquilla, salvo el tramo pedido) la salida aparece aunque no pase por esta estación.
      v.estacionId = sube
      v.destinoId = baja
      v.empresaIds = []
      await v.cargarSalidas()
      if ((sube !== null || baja !== null) && !v.salidas.some((r) => r.id === salida)) {
        v.estacionId = null
        v.destinoId = null
        await v.cargarSalidas()
      }
      v.asientoPorAbrir = asiento
      if (v.salidaId === salida) v.cerrarSalida()
      await v.elegirSalida(salida)
    } else if (fecha) await v.cargarSalidas()
    if (reasignarIds.length) await v.iniciarReasignacion(reasignarIds)
  }

  let iniciando: Promise<void> | null = null
  onMount(() => {
    const reloj = setInterval(() => (ahora = Date.now()), 60_000)
    return () => clearInterval(reloj)
  })
  // Al entrar y cada vez que llega un enlace a otra salida con la pantalla ya abierta.
  $effect(() => {
    const q = page.url.search
    untrack(() => void abrirPedido(new URLSearchParams(q)))
  })
</script>

{#snippet botonesCobro(movil = false)}
  {#if v.reasignacion}
    <Boton variante="principal" icono="swap-horiz" ocupado={v.vendiendo} disabled={!v.puedeReasignar} onclick={() => (confirmandoReasignacion = true)} class={movil ? '' : 'w-full'}>Reasignar</Boton>
  {:else}
    {#if conCortesia}
      <Boton icono={ctx?.permisos.cortesia ? undefined : 'lock-outline'} disabled={!v.puedeVender} title={ctx?.permisos.cortesia ? undefined : 'Requiere una autorización'} onclick={() => abrirCobro(true)}>Cortesía</Boton>
    {/if}
    <Boton variante="principal" disabled={!v.puedeVender} onclick={() => abrirCobro(false)} class={movil ? '' : 'flex-1'}>{etiquetaCobro}{#if !movil && v.total} {v.total.texto}{/if}</Boton>
  {/if}
{/snippet}

<svelte:head><title>Venta de boletos</title></svelte:head>

<div class="@container px-3 pt-4 pb-28 sm:px-5 @4xl:pb-8">
  {#if v.errorCarga}
    <div class="mb-4 flex items-center gap-3 rounded-md bg-rojo-suave p-3 text-rojo">
      <span class="flex-1">{v.errorCarga}</span>
      <Boton tam="sm" onclick={() => v.iniciar()}>Reintentar</Boton>
    </div>
  {/if}

  <div bind:this={grilla} class="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_23.5rem] @6xl:grid-cols-[minmax(0,1fr)_26rem]">
    <!-- Salidas -->
    <section class="flex min-w-0 flex-col gap-4" aria-label="Salidas">
      {#if v.reasignacion}
        {@const r = v.reasignacion}
        <div class="flex flex-col gap-3 rounded-lg border-2 border-ambar bg-ambar-suave/50 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="font-semibold">Reasignando {r.boletos.length === 1 ? 'un boleto' : `${r.boletos.length} boletos`} de la venta {r.ventaId}</p>
            <Boton tam="sm" variante="quieto" onclick={() => v.cancelarReasignacion()}>Dejar de reasignar</Boton>
          </div>
          <ul class="flex flex-col gap-1.5">
            {#each v.parejas as p (p.boleto.id)}
              <li class="flex flex-wrap items-baseline justify-between gap-x-3">
                <span><span class="letrero text-lg font-bold">{p.boleto.asiento.numero}</span> <span class="text-tinta-2">{fechaCorta(p.boleto.salida.fecha)}, {p.boleto.precio?.texto}</span></span>
                {#if p.asiento !== null}
                  <span class="tabular-nums {p.igual === false ? 'text-rojo' : 'text-jade'}">pasa al {numeroDe(p.asiento)}, {p.precio?.texto ?? '…'}</span>
                {:else}
                  <span class="text-tinta-2">elige su asiento nuevo</span>
                {/if}
              </li>
            {/each}
          </ul>
          {#if v.parejas.some((p) => p.igual === false)}
            <p class="text-sm">El precio del asiento elegido no es el del boleto. Cambia de asiento o de tramo, o cobra el trayecto completo si así se vendió.</p>
          {/if}
        </div>
      {/if}

      <div class="flex flex-wrap items-end gap-3">
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Día de salida</span>
          <div class="flex h-10 items-stretch overflow-hidden rounded-md border border-linea-2 bg-papel">
            <button class="grid w-10 place-items-center text-tinta-2 hover:bg-realce" aria-label="Día anterior: {etiquetaDia(-1)}" title={etiquetaDia(-1)} onclick={() => moverDia(-1)}><Icono nombre="chevron-left" /></button>
            <label class="relative flex min-w-36 items-center justify-center border-x border-linea px-3 font-semibold capitalize-first">
              {etiquetaDia(0)}
              <input type="date" class="absolute inset-0 cursor-pointer opacity-0" value={v.fecha} onchange={(e) => fijarFecha(e.currentTarget.value)} aria-label="Elegir el día" />
            </label>
            <button class="grid w-10 place-items-center text-tinta-2 hover:bg-realce" aria-label="Día siguiente: {etiquetaDia(1)}" title={etiquetaDia(1)} onclick={() => moverDia(1)}><Icono nombre="chevron-right" /></button>
          </div>
        </div>
        <label class="flex min-w-40 flex-1 flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Sube en</span>
          <EstacionSelect valor={v.estacionId} estaciones={ctx?.estaciones ?? []} propio={ctx?.estacion?.departamento} oncambio={(id) => ((v.estacionId = id), v.cambiarFiltroEstacion())} />
        </label>
        <label class="flex min-w-40 flex-1 flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Baja en</span>
          <EstacionSelect valor={v.destinoId} estaciones={ctx?.estaciones ?? []} oncambio={(id) => ((v.destinoId = id), v.cambiarFiltroEstacion())} />
        </label>
      </div>

      {#if v.empresas.length > 1}
        <div class="flex flex-wrap gap-2" role="group" aria-label="Empresas">
          {#each v.empresas as e (e.id)}
            {@const activa = v.empresaIds.includes(e.id)}
            <button class="h-8 rounded-full border px-3 text-sm transition-colors {activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}" aria-pressed={activa}
              onclick={() => (v.empresaIds = activa ? v.empresaIds.filter((x) => x !== e.id) : [...v.empresaIds, e.id])}>{e.nombre}</button>
          {/each}
        </div>
      {/if}

      {#if anteriores.length}
        <button class="self-start text-sm font-medium text-tinta-2 underline-offset-4 hover:text-tinta hover:underline" onclick={() => (verAnteriores = !verAnteriores)}>
          {verAnteriores ? 'Ocultar las que ya salieron' : `Ver las ${anteriores.length} que ya salieron hoy`}
        </button>
      {/if}

      <SalidasTablero salidas={mostradas} cargando={v.cargandoSalidas} salidaId={v.salidaId} {puedeCrearTarifa} onelegir={elegirSalida} oncreartarifa={crearTarifa} />
    </section>

    <!-- El boleto -->
    <aside bind:this={boleto} class="boleto flex min-w-0 scroll-mt-20 flex-col rounded-lg border border-linea-2 bg-papel @4xl:sticky @4xl:top-18 @4xl:max-h-[calc(100dvh-5.5rem)] @4xl:overflow-y-auto" aria-label="Boleto">
      <div class="flex flex-col gap-2 p-4">
        <label class="text-sm font-medium text-tinta-2" for="venta-cliente">{v.reasignacion ? 'Cliente de la venta' : 'Facturar a'}</label>
        {#if v.reasignacion}
          <p class="font-medium">{v.cliente?.nombreCompleto ?? '—'}{#if v.cliente}<span class="font-normal text-tinta-2">, NIT {v.cliente.nit}</span>{/if}</p>
        {:else}
          <ClienteBuscador cliente={v.cliente} onelegir={(c) => (v.cliente = c)} id="venta-cliente" conComodin={ctx?.canal === 'estacion'} />
        {/if}
      </div>

      <div class="border-t border-linea p-4">
        {#if v.cargandoDetalle}
          <div class="flex flex-col items-center gap-3" aria-busy="true">
            <div class="h-6 w-3/4 animate-pulse rounded bg-realce"></div>
            <div class="h-72 w-44 animate-pulse rounded-[1.4rem_1.4rem_.8rem_.8rem] bg-realce"></div>
          </div>
        {:else if v.detalle && salidaAbierta}
          {@const sube = paradaDe(v.sube)}
          {@const baja = paradaDe(v.baja)}
          <div class="mb-4 flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <p class="flex items-baseline gap-2">
                <span class="letrero text-3xl leading-none font-bold">{sube?.hora ? horaViaje({ hora: sube.hora, aprox: false }) : fechaCorta(v.detalle.salida)}</span>
              </p>
              <p class="mt-1 font-medium">{sube?.nombre ?? v.detalle.ruta.origen.nombre} → {baja?.nombre ?? v.detalle.ruta.destino.nombre}</p>
              <p class="text-sm text-tinta-2">{[salidaAbierta.empresa?.nombre, salidaAbierta.bus ? `bus ${salidaAbierta.bus.codigo}` : null].filter(Boolean).join(', ')}</p>
            </div>
            <button class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cerrar la salida" onclick={() => v.cerrarSalida()}><Icono nombre="close" /></button>
          </div>
          {#if v.noVendible}<p class="mb-3 rounded-md bg-ambar-suave p-3 text-sm">{v.noVendible}</p>{/if}
          <div class="flex justify-center overflow-x-auto pb-1">
            <Croquis elementos={v.detalle.croquis} estado={v.estadoAsiento} interactivo inspeccionable onasiento={(a) => a.id != null && v.alternarAsiento(a.id)} onocupado={inspeccionar} />
          </div>
          <div class="mt-4 flex flex-col gap-2">
            <p class="text-sm text-tinta-2"><span class="font-semibold text-tinta tabular-nums">{v.ocupados.length}</span> de {v.asientosCroquis.length} ocupados en este tramo</p>
            <Leyenda estados={LEYENDA} {conteos} />
          </div>
          {#if v.puedeCobrarCompleto}
            <label class="mt-4 flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" class="mt-0.5 size-4 accent-jade" checked={v.cobrarTrayectoCompleto} onchange={(e) => v.fijarCobroCompleto(e.currentTarget.checked)} />
              Cobrar el trayecto completo ({v.detalle.ruta.origen.nombre} → {v.detalle.ruta.destino.nombre})
            </label>
          {/if}
        {:else}
          <div class="flex flex-col items-center gap-2 py-10 text-center text-tinta-2">
            <Icono nombre="directions-bus-outline" tam={36} class="text-tinta-3" />
            <p>Elige una salida para ver sus asientos.</p>
          </div>
        {/if}
      </div>

      {#if elegidos.length && !v.reasignacion}
        <div class="flex flex-col gap-4 border-t border-linea p-4">
          {#each elegidos as g (g.clave)}
            <div class="flex flex-col gap-2">
              {#if v.variasSalidas || !g.abierta}
                <p class="text-sm"><span class="font-semibold">{g.ruta}</span> <span class="text-tinta-2">{g.fecha}</span></p>
              {/if}
              <ul class="flex flex-col gap-2">
                {#each g.lineas as l, i (l.asiento)}
                  <li class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2">
                    <button class="letrero group relative grid h-9 place-items-center rounded-md bg-jade text-lg font-bold text-sobre-jade" aria-label="Quitar el asiento {l.numero}" title="Quitar" onclick={() => v.quitarAsiento(g.clave, l.asiento)}>
                      <span class="group-hover:opacity-0">{l.numero}</span>
                      <Icono nombre="close" tam={18} class="absolute opacity-0 group-hover:opacity-100" />
                    </button>
                    <ClienteBuscador compacto cliente={l.pasajero ?? (i === 0 ? v.cliente : null)} placeholder={i === 0 ? `Viaja ${v.cliente?.nombreCompleto ?? 'el cliente'}` : 'Quién viaja'} onelegir={(c) => v.fijarPasajero(g.clave, l.asiento, c)} />
                    <span class="text-right text-sm tabular-nums">{l.precio}</span>
                  </li>
                {/each}
              </ul>
            </div>
          {/each}
          {#if v.cliente}
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Observación</span>
              <input class={control} maxlength="255" bind:value={v.observacion} placeholder="P. ej. viaja con mascota" />
            </label>
          {/if}
        </div>
      {/if}

      <div class="troquel mt-auto flex flex-col gap-3 p-4 pt-5">
        <div class="flex items-baseline justify-between gap-3" aria-live="polite">
          <span class="text-tinta-2">{v.totalAsientos === 0 ? 'Sin asientos' : v.totalAsientos === 1 ? '1 asiento' : `${v.totalAsientos} asientos`}{#if v.variasSalidas}, {v.grupos.length} salidas{/if}</span>
          <span class="letrero text-4xl leading-none font-bold tabular-nums">{v.total?.texto ?? '—'}</span>
        </div>
        {#if v.errorCotizacion}<p class="rounded-md bg-ambar-suave p-3 text-sm">{v.errorCotizacion}</p>{/if}
        {#if !v.cliente && v.totalAsientos && !v.reasignacion}<p class="text-sm text-tinta-2">Elige a quién se factura para poder cobrar.</p>{/if}
        <div class="hidden gap-2 @4xl:flex">{@render botonesCobro()}</div>
        {#if ctx?.agencia}<p class="text-sm text-tinta-2">Saldo de la agencia: <span class="font-semibold text-tinta">{ctx.agencia.saldo.texto}</span></p>{/if}
      </div>
    </aside>
  </div>

  <!-- Teléfono: el total y el cobro siempre a mano, sobre la barra de accesos. -->
  <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 border-t border-linea bg-papel/95 px-4 py-2 backdrop-blur lg:bottom-0 lg:pb-[calc(.5rem+env(safe-area-inset-bottom))] lg:left-60 @4xl:hidden">
    <div class="min-w-0 leading-tight" aria-live="polite">
      <span class="block text-xs text-tinta-2">{v.totalAsientos} {v.totalAsientos === 1 ? 'asiento' : 'asientos'}</span>
      <span class="letrero block truncate text-2xl font-bold tabular-nums">{v.total?.texto ?? '—'}</span>
    </div>
    <div class="flex shrink-0 gap-2">{@render botonesCobro(true)}</div>
  </div>
</div>

{#if cobro}<CobroDialogo cortesia={cobro.cortesia} oncerrar={() => (cobro = null)} onconfirmar={confirmar} />{/if}
{#if v.falloFacturacion}
  <FalloFacturacion fallo={v.falloFacturacion} ocupado={v.vendiendo} consecuencia={consecuenciaFallo} oncancelar={() => v.cancelarVenta()} onreintentar={reintentar} />
{:else if v.comprobantes.length}
  <VentaHecha comprobantes={v.comprobantes} reasignacion={v.comprobanteReasignado} oncerrar={() => v.nuevaVenta()} />
{/if}
{#if inspeccion}
  {#key `${inspeccion.salida}/${inspeccion.asiento}`}
    <DetalleAsiento salidaId={inspeccion.salida} asientoId={inspeccion.asiento} ancla={inspeccion.ancla}
      onanular={(b) => ((inspeccion = null), (anular = [b.id]))}
      onreasignar={(b) => ((inspeccion = null), void v.iniciarReasignacion([b.id]))}
      oncancelar={(b) => ((inspeccion = null), (cancelar = b))}
      oncerrar={() => (inspeccion = null)} />
  {/key}
{/if}
{#if anular.length}<AnularDialogo ids={anular} onlisto={() => void v.recargarSalida()} oncerrar={() => (anular = [])} />{/if}
{#if cancelar}<CancelarDialogo boleto={cancelar} onlisto={() => void v.recargarSalida()} oncerrar={() => (cancelar = null)} />{/if}
{#if confirmandoReasignacion}
  {@const n = v.reasignacion?.boletos.length ?? 0}
  <Dialogo titulo="¿Reasignar a esta salida?" ancho="sm" bind:abierto={() => true, (x) => !x && (confirmandoReasignacion = false)}>
    <p>{n === 1 ? 'El boleto pasa' : `Los ${n} boletos pasan`} a los asientos elegidos. El original queda reasignado y su asiento libre. Se imprime el ticket nuevo.</p>
    {#snippet pie()}
      <Boton variante="quieto" onclick={() => (confirmandoReasignacion = false)}>Volver</Boton>
      <Boton variante="principal" ocupado={v.vendiendo} onclick={reasignar}>Reasignar</Boton>
    {/snippet}
  </Dialogo>
{/if}

<style>
  /* El talón del boleto: una línea troquelada con dos muescas. */
  .troquel {
    position: relative;
    border-top: 2px dashed var(--linea-2);
  }
  .troquel::before,
  .troquel::after {
    content: '';
    position: absolute;
    top: -0.65rem;
    width: 1.2rem;
    height: 1.2rem;
    border-radius: 99px;
    background: var(--anden);
    border: 1px solid var(--linea-2);
  }
  .troquel::before { left: -0.65rem; clip-path: inset(0 0 0 50%); }
  .troquel::after { right: -0.65rem; clip-path: inset(0 50% 0 0); }
  .boleto { overflow-x: clip; }
  .capitalize-first::first-letter { text-transform: uppercase; }
</style>
