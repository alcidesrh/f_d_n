<script lang="ts">
  /**
   * Venta de boletos en taquilla y agencias (ADR-021). A la izquierda, el
   * tablero de salidas del día con sus filtros y, debajo, a quién se factura;
   * a la derecha, el boleto que se va armando: el croquis de la salida abierta con la
   * ocupación en vivo, los asientos elegidos y el cobro. Lo elegido se
   * conserva al cambiar de salida o de día: al cobrar sale una venta por
   * salida, cada una con su factura y su ticket.
   */
  import EnviarPorChat from '#lib/chat/EnviarPorChat.svelte'
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { onMount, tick, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import CancelarDialogo from '#lib/boleto/CancelarDialogo.svelte'
  import ChequearDialogo from '#lib/boleto/ChequearDialogo.svelte'
  import ConsultarDialogo from '#lib/boleto/ConsultarDialogo.svelte'
  import CorreoDialogo from '#lib/boleto/CorreoDialogo.svelte'
  import RevertirDialogo from '#lib/boleto/RevertirDialogo.svelte'
  import { descargarBoletoPdf } from '#lib/boleto/pdf.ts'
  import { reimprimirBoletos } from '#lib/boleto/reimprimir.ts'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import Leyenda from '#lib/croquis/Leyenda.svelte'
  import type { AccionBoleto } from '#lib/dominio/boleto/listado.ts'
  import type { BoletoACancelar, BoletoFila } from '#lib/dominio/boleto/types.ts'
  import type { AsientoCroquis, EstadoAsiento } from '#lib/dominio/croquis/types.ts'
  import { conteosPorEstado, horaViaje } from '#lib/dominio/venta/modelo.ts'
  import type { Comprobante, SalidaResumen } from '#lib/dominio/venta/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirTicket, ticketsPorAsiento } from '#lib/impresion/ticket.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import CobroDialogo from '#lib/venta/CobroDialogo.svelte'
  import DetalleAsiento from '#lib/venta/DetalleAsiento.svelte'
  import DiaPicker from '#lib/venta/DiaPicker.svelte'
  import EstacionCombobox from '#lib/venta/EstacionCombobox.svelte'
  import FalloFacturacion from '#lib/venta/FalloFacturacion.svelte'
  import SalidasTablero from '#lib/venta/SalidasTablero.svelte'
  import VentaHecha from '#lib/venta/VentaHecha.svelte'
  import { fechaCorta, venta, type OpcionesCobro } from '#lib/venta/estado.svelte.ts'

  const v = venta()
  const ctx = $derived(v.contexto)

  /** Lo que se abre sobre la pantalla desde el detalle de un asiento. */
  type DialogoBoleto =
    | { tipo: 'consultar'; id: number }
    | { tipo: 'correo' | 'chequear' | 'revertir'; boleto: BoletoFila }
    | { tipo: 'cancelar'; boleto: BoletoACancelar }
    | { tipo: 'anular'; ids: number[] }

  let cobro = $state<{ cortesia: boolean } | null>(null)
  let ultimas: OpcionesCobro | null = null
  let dialogo = $state<DialogoBoleto | null>(null)
  let chatDe = $state<number | null>(null)
  /** La bitácora de un boleto; también se abre desde Consultar, encima de él. */
  let bitacoraDe = $state<number | null>(null)
  let inspeccion = $state.raw<{ salida: number; asiento: number; ancla: HTMLElement } | null>(null)
  let confirmandoReasignacion = $state(false)
  let verAnteriores = $state(false)
  let ahora = $state(Date.now())
  let grilla: HTMLElement | undefined = $state()
  let boleto: HTMLElement | undefined = $state()
  let croquis = $state<ReturnType<typeof Croquis> | null>(null)
  /**
   * Al abrir «Anular» desde un asiento: cómo se veía cada asiento ocupado de la
   * salida. Al terminar, los que quedaron libres despiden a su pasajero, que
   * camina del asiento a la puerta cuando se cierra el diálogo.
   */
  let ocupadosAlAnular: Map<number, EstadoAsiento> | null = null
  let porDespedir = $state.raw<{ asiento: number; estado: EstadoAsiento }[]>([])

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
        sentido: v.idaVuelta ? g.sentido : null,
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

  /** `mié 17 dic`: el día de un sentido en el selector de ida y vuelta. */
  function diaCorto(iso: string | null) {
    if (!iso) return 'sin fecha'
    const [y, m, d] = iso.split('-').map(Number)
    return new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(y!, m! - 1, d!))
  }
  const estacion = (id: number | null) => ctx?.estaciones.find((e) => e.id === id)?.nombre ?? null
  function cambiarSentido(s: 'ida' | 'regreso') {
    verAnteriores = false
    void v.cambiarSentido(s)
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

  /** Una acción del boleto desde su asiento: las mismas que en /boletos, con su aviso si falla. */
  async function accionBoleto(a: AccionBoleto, b: BoletoFila) {
    inspeccion = null
    switch (a) {
      case 'consultar':
        dialogo = { tipo: 'consultar', id: b.id }
        break
      case 'bitacora':
        bitacoraDe = b.id
        break
      case 'reasignar':
        await v.iniciarReasignacion([b.id])
        break
      case 'anular':
        ocupadosAlAnular = new Map(v.asientosCroquis.flatMap((x) => (x.id != null ? [[x.id, v.estadoAsiento(x)] as const] : [])))
        dialogo = { tipo: 'anular', ids: [b.id] }
        break
      case 'cancelar':
        dialogo = { tipo: 'cancelar', boleto: b }
        break
      case 'correo':
      case 'chequear':
      case 'revertir':
        dialogo = { tipo: a, boleto: b }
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
      case 'chat':
        chatDe = b.id
        break
    }
  }

  /** Tras anular: se recarga la salida y se ve quién quedó libre. */
  async function alAnular() {
    const antes = ocupadosAlAnular
    const salida = v.salidaId
    await v.recargarSalida()
    if (!antes || salida == null || v.salidaId !== salida) return
    const ocupadoAntes = (e: EstadoAsiento) => e !== 'disponible' && e !== 'seleccionado' && e !== 'bloqueado' && !e.startsWith('recomendado-')
    porDespedir = v.asientosCroquis.flatMap((a) => {
      const e = a.id != null ? antes.get(a.id) : undefined
      return a.id != null && e && ocupadoAntes(e) && !ocupadoAntes(v.estadoAsiento(a)) ? [{ asiento: a.id, estado: e }] : []
    })
  }

  // Cerrado el diálogo de anular, los pasajeros de los asientos liberados salen por la puerta.
  $effect(() => {
    if (dialogo || !porDespedir.length || !croquis) return
    const lista = porDespedir
    const mapa = croquis
    porDespedir = []
    ocupadosAlAnular = null
    setTimeout(() => mapa.despedir(lista), 220)
  })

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
    const q = urlActual().search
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
          <span class="text-sm font-medium text-tinta-2">{v.idaVuelta && v.sentido === 'regreso' ? 'Día del regreso' : 'Día de salida'}</span>
          <DiaPicker valor={v.fecha} etiqueta={etiquetaDia(0)} anterior={etiquetaDia(-1)} siguiente={etiquetaDia(1)} onmover={moverDia} oncambio={fijarFecha} />
        </div>
        <div class="flex min-w-40 flex-1 flex-col gap-1.5">
          <label class="text-sm font-medium text-tinta-2" for="venta-sube">Sube en</label>
          <EstacionCombobox id="venta-sube" valor={v.estacionId} estaciones={ctx?.estaciones ?? []} propio={ctx?.estacion?.departamento} oncambio={(id) => ((v.estacionId = id), v.cambiarFiltroEstacion())} />
        </div>
        <div class="flex min-w-40 flex-1 flex-col gap-1.5">
          <label class="text-sm font-medium text-tinta-2" for="venta-baja">Baja en</label>
          <EstacionCombobox id="venta-baja" valor={v.destinoId} estaciones={ctx?.estaciones ?? []} oncambio={(id) => ((v.destinoId = id), v.cambiarFiltroEstacion())} />
        </div>
      </div>

      {#if !v.reasignacion || v.empresas.length > 1}
        <!-- Ida y vuelta a la izquierda; el filtro de empresas, al extremo derecho. -->
        <div class="flex flex-wrap items-center gap-3">
          {#if !v.reasignacion}
            <div class="flex flex-wrap items-center gap-3">
              <label class="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" class="size-4 accent-jade" checked={v.idaVuelta} onchange={(e) => void v.fijarIdaVuelta(e.currentTarget.checked)} />
                Ida y vuelta
              </label>
              {#if v.idaVuelta}
                <div class="flex rounded-lg border border-linea-2 bg-papel p-0.5" role="radiogroup" aria-label="Viaje que se está eligiendo">
                  {#each ['ida', 'regreso'] as const as s (s)}
                    {@const activo = v.sentido === s}
                    {@const n = v.grupos.filter((g) => g.sentido === s).reduce((t, g) => t + g.asientos.length, 0)}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      class="flex h-9 items-center gap-2 rounded-md px-3 text-sm transition-colors mov-150 {activo ? 'bg-jade text-sobre-jade' : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
                      onclick={() => cambiarSentido(s)}>
                      <Icono nombre={s === 'ida' ? 'arrow-forward' : 'arrow-back'} tam={16} />
                      <span class="font-semibold">{s === 'ida' ? 'Ida' : 'Regreso'}</span>
                      <span class="{activo ? 'text-sobre-jade/80' : 'text-tinta-3'} tabular-nums">{diaCorto(v.fechaDe(s) ?? (s === 'regreso' ? v.fechaDe('ida') : null))}</span>
                      {#if n}<span class="grid min-w-5 place-items-center rounded-full px-1 text-xs font-semibold tabular-nums {activo ? 'bg-sobre-jade/20' : 'bg-jade-suave text-jade'}" aria-label="{n} asientos">{n}</span>{/if}
                    </button>
                  {/each}
                </div>
                {#if v.sentido === 'regreso' && (estacion(v.estacionId) || estacion(v.destinoId))}
                  <p class="text-sm text-tinta-2">De {estacion(v.estacionId) ?? 'cualquier estación'} a {estacion(v.destinoId) ?? 'cualquier estación'}</p>
                {/if}
              {/if}
            </div>
          {/if}
          {#if v.empresas.length > 1}
            <div class="ml-auto flex flex-wrap justify-end gap-2" role="group" aria-label="Empresas">
              {#each v.empresas as e (e.id)}
                {@const activa = v.empresaIds.includes(e.id)}
                <button class="h-8 rounded-full border px-3 text-sm transition-colors {activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}" aria-pressed={activa}
                  onclick={() => (v.empresaIds = activa ? v.empresaIds.filter((x) => x !== e.id) : [...v.empresaIds, e.id])}>{e.nombre}</button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}

      <!-- Alto fijo y desplazable: «Facturar a», debajo, queda a la vista. -->
      <div class="relative flex h-[min(32rem,max(12rem,calc(100dvh-30rem)))] flex-col overflow-y-auto overscroll-contain rounded-lg border border-linea">
        {#if anteriores.length}
          <div class="sticky top-0 z-[2] flex justify-center bg-anden/95 px-3 py-2 backdrop-blur">
            <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors {verAnteriores ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 bg-papel text-tinta-2 hover:bg-realce'}" aria-pressed={verAnteriores} onclick={() => (verAnteriores = !verAnteriores)}>
              <Icono nombre={verAnteriores ? 'visibility-off-outline' : 'visibility-outline'} tam={16} />
              {verAnteriores ? 'Ocultar iniciadas' : `Ver iniciadas (${anteriores.length})`}
            </button>
          </div>
        {/if}
        <SalidasTablero salidas={mostradas} cargando={v.cargandoSalidas} salidaId={v.salidaId} {puedeCrearTarifa} onelegir={elegirSalida} oncreartarifa={crearTarifa} />
      </div>

      <div class="flex flex-col gap-2 rounded-lg border border-linea-2 bg-papel p-4">
        <label class="text-sm font-medium text-tinta-2" for="venta-cliente">{v.reasignacion ? 'Cliente de la venta' : 'Facturar a'}</label>
        {#if v.reasignacion}
          <p class="font-medium">{v.cliente?.nombreCompleto ?? '—'}{#if v.cliente}<span class="font-normal text-tinta-2">, NIT {v.cliente.nit}</span>{/if}</p>
        {:else}
          <div class="w-full max-w-xl">
            <ClienteBuscador cliente={v.cliente} onelegir={(c) => (v.cliente = c)} id="venta-cliente" conComodin={ctx?.canal === 'estacion'} />
          </div>
        {/if}
      </div>
    </section>

    <!-- El boleto -->
    <aside bind:this={boleto} class="boleto flex min-w-0 scroll-mt-20 flex-col rounded-lg border border-linea-2 bg-papel @4xl:sticky @4xl:top-18 @4xl:max-h-[calc(100dvh-5.5rem)] @4xl:overflow-y-auto" aria-label="Boleto">
      <div class="p-4">
        {#if v.cargandoDetalle}
          <div class="flex flex-col items-center gap-3" aria-busy="true">
            <div class="h-6 w-3/4 animate-pulse rounded bg-realce"></div>
            <div class="h-72 w-44 animate-pulse rounded-[1.4rem_1.4rem_.8rem_.8rem] bg-realce"></div>
          </div>
        {:else if v.detalle && salidaAbierta}
          {@const sube = paradaDe(v.sube)}
          {@const baja = paradaDe(v.baja)}
          {@const total = v.asientosCroquis.length}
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
          <div class="pantalla">
            <div class="flex justify-center overflow-x-auto pb-1">
              <Croquis bind:this={croquis} elementos={v.detalle.croquis} estado={v.estadoAsiento} interactivo inspeccionable tablero onasiento={(a) => a.id != null && v.alternarAsiento(a.id)} onocupado={inspeccionar} />
            </div>
            <div class="mt-3 flex flex-col gap-1.5" role="meter" aria-label="Ocupación en este tramo" aria-valuemin={0} aria-valuemax={total} aria-valuenow={v.ocupados.length}>
              <div class="ocupacion" aria-hidden="true"><span class="ocupacion-nivel" style:width="{total ? Math.min(100, (v.ocupados.length / total) * 100) : 0}%"></span></div>
              <p class="text-sm text-tinta-2"><span class="font-semibold text-tinta tabular-nums">{v.ocupados.length}</span> de {total} ocupados en este tramo</p>
            </div>
          </div>
          <div class="mt-4 flex flex-col gap-2">
            <Leyenda estados={LEYENDA} {conteos} tablero />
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
              {#if v.variasSalidas || !g.abierta || g.sentido}
                <p class="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  {#if g.sentido}<span class="rounded bg-jade-suave px-1.5 py-0.5 text-xs font-semibold text-jade">{g.sentido === 'ida' ? 'Ida' : 'Regreso'}</span>{/if}
                  <span class="font-semibold">{g.ruta}</span> <span class="text-tinta-2">{g.fecha}</span>
                </p>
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
      onaccion={accionBoleto}
      oncerrar={() => (inspeccion = null)} />
  {/key}
{/if}
{#if dialogo?.tipo === 'consultar'}
  <ConsultarDialogo id={dialogo.id} onver={(id) => (dialogo = { tipo: 'consultar', id })} onbitacora={(id) => (bitacoraDe = id)} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'correo'}
  <CorreoDialogo boleto={dialogo.boleto} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'chequear'}
  <ChequearDialogo boleto={dialogo.boleto} onlisto={() => void v.recargarSalida()} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'revertir'}
  <RevertirDialogo boleto={dialogo.boleto} onlisto={() => void v.recargarSalida()} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'cancelar'}
  <CancelarDialogo boleto={dialogo.boleto} onlisto={() => void v.recargarSalida()} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'anular'}
  <AnularDialogo ids={dialogo.ids} onlisto={() => void alAnular()} oncerrar={() => (dialogo = null)} />
{/if}
{#if bitacoraDe !== null}<BitacoraDialogo tipo="boleto" id={bitacoraDe} oncerrar={() => (bitacoraDe = null)} />{/if}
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

  /* El croquis en la pantalla del tablero: un panel apenas iluminado por el acento. */
  .pantalla {
    border: 1px solid var(--linea);
    border-radius: var(--radius-xl);
    padding: 0.9rem 0.75rem 0.75rem;
    background:
      radial-gradient(90% 55% at 50% 0%, color-mix(in oklch, var(--jade) 8%, transparent), transparent 75%),
      var(--anden);
    box-shadow: inset 0 1px 2px rgb(0 0 0 / calc(0.06 * var(--ap-sombras)));
  }
  /* La ocupación como medidor de diez segmentos. */
  .ocupacion {
    height: 0.4rem;
    border-radius: 99px;
    background: var(--linea);
    overflow: hidden;
    mask: repeating-linear-gradient(to right, #000 0 calc(10% - 2px), transparent calc(10% - 2px) 10%);
  }
  .ocupacion-nivel {
    display: block;
    height: 100%;
    background: linear-gradient(to right, color-mix(in oklch, var(--jade) 65%, var(--papel)), var(--jade));
    transition: width calc(400ms * var(--ap-movimiento)) ease-out;
  }
  @media (prefers-reduced-motion: reduce) {
    .ocupacion-nivel { transition: none; }
  }
</style>
{#if chatDe !== null}<EnviarPorChat referencias={[{ tipo: 'BoletoAsiento', id: chatDe }]} oncerrar={() => (chatDe = null)} />{/if}
