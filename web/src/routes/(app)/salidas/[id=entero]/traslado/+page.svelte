<script lang="ts">
  /**
   * Traslado de boletos (ADR-079). Dos casos:
   *
   * - «Cambiar bus» (`?bus=`): la salida toma otro bus, de cualquier
   *   distribución; a la derecha, el bus nuevo vacío. Al guardar no puede
   *   quedar ningún boleto en el bus anterior.
   * - «Pasar a otra salida» (`?salida=`): a la derecha, otra salida con sus
   *   boletos; se pasa en los dos sentidos. Se busca por empresa (al abrir, la
   *   de la salida), ruta y día. De otra empresa, cada venta pasa entera y su
   *   factura se anula y se emite de nuevo por la otra empresa al guardar.
   *
   * Elegir asientos, Mover (lo elegido o, sin nada elegido, todo lo de la
   * izquierda, por posición en el bus), arrastrar un asiento a otro (sobre uno
   * ocupado, intercambian), Deshacer, Guardar e informe en PDF. `?modo=salida`
   * abre el segundo caso sin salida elegida. Reglas en `dominio/traslado/plan`.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onDestroy, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { BusOpcion, DetalleSalida, OpcionesSalidas } from '#lib/dominio/salida/types.ts'
  import {
    asientoEn,
    boletos,
    boletosEn,
    cambiados,
    colocar,
    entreEmpresas,
    inicial,
    LADOS,
    pedido,
    pendientes,
    porPosicion,
    reservadoEn,
    ventasPartidas,
    ventasQueCambian,
    type Lugar,
    type Plan,
  } from '#lib/dominio/traslado/plan.ts'
  import type { BoletoTraslado, Lado, ModoTraslado, ResultadoTraslado, SalidaCandidata, VistaTraslado } from '#lib/dominio/traslado/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import RutaSelect from '#lib/salida/RutaSelect.svelte'
  import { fetchDetalle, fetchOpciones } from '#lib/salida/api.ts'
  import CroquisTraslado from '#lib/traslado/CroquisTraslado.svelte'
  import { fetchCandidatas, fetchInformeTraslado, fetchVistaTraslado, guardarTraslado } from '#lib/traslado/api.ts'
  import { Arrastre } from '#lib/traslado/arrastre.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion as seleccionClase } from '#lib/ui/estilos.ts'

  const MODOS: { id: ModoTraslado; nombre: string }[] = [
    { id: 'bus', nombre: 'Cambiar bus' },
    { id: 'salida', nombre: 'Pasar a otra salida' },
  ]

  const salidaId = $derived(Number(page.params.id))
  let salida = $state.raw<DetalleSalida | null>(null)
  let opciones = $state.raw<OpcionesSalidas | null>(null)
  let candidatas = $state.raw<SalidaCandidata[]>([])
  let cargandoCandidatas = $state(false)
  /** Buscador de salidas: `empresa` undefined = aún sin la de la salida (se pone al cargarla). */
  let filtro = $state<{ empresa: number | null | undefined; ruta: number | null; dia: string | null }>({ empresa: undefined, ruta: null, dia: null })
  let modo = $state<ModoTraslado>('bus')
  let destinoId = $state<number | null>(null)

  let vista = $state.raw<VistaTraslado | null>(null)
  let plan = $state.raw<Plan | null>(null)
  let seleccion = $state.raw(new Set<string>())
  let conflictos = $state.raw(new Set<number>())
  let cargando = $state(false)
  let error = $state('')
  let guardando = $state(false)
  let confirmar = $state(false)
  let guardado = $state.raw<ResultadoTraslado | null>(null)
  let generando = $state(false)

  const modoBus = $derived(vista?.modo === 'bus')
  /** Otro bus de la empresa de la salida, con croquis. */
  const buses = $derived<BusOpcion[]>(
    (opciones?.buses ?? []).filter((b) => b.id !== salida?.bus?.id && b.croquisId != null && (!salida?.empresa || b.empresaId === salida.empresa.id)),
  )
  const clases = $derived(new Map((opciones?.clases ?? []).map((c) => [c.id, c.nombre])))
  const etiquetaBus = (b: BusOpcion) => [b.codigo, b.matricula, b.claseId ? clases.get(b.claseId) : null].filter(Boolean).join(', ') + (b.mantenimiento === 'vencido' ? ' (mantenimiento vencido)' : '')

  const fechaLarga = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const fechaCorta = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const etiquetaCandidata = (s: SalidaCandidata) =>
    `${fechaCorta(s.fecha)}, ${s.ruta}${s.bus ? `, bus ${s.bus}` : ''} (salida ${s.id}; ${s.vendidos} de ${s.capacidad} vendidos, ${s.compatibles} compatibles${s.otraEmpresa ? `; ${s.empresa?.nombre ?? 'otra empresa'}` : ''})`
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  const tituloLado = (l: Lado) => (l === 'origen' ? (modoBus ? 'Bus actual' : 'Esta salida') : modoBus ? 'Bus nuevo' : 'Otra salida')

  // —— Carga ——
  async function cargarSalida() {
    try {
      salida = await fetchDetalle(salidaId)
      filtro.empresa ??= salida.empresa?.id ?? null
    } catch (e) {
      error = textoDeError(e)
    }
  }

  async function cargarOpciones() {
    if (opciones) return
    try {
      opciones = await fetchOpciones()
    } catch (e) {
      error = textoDeError(e)
    }
  }

  let pedidoCandidatas = 0
  async function cargarCandidatas() {
    const n = ++pedidoCandidatas
    cargandoCandidatas = true
    try {
      const r = await fetchCandidatas(salidaId, { empresa: filtro.empresa, ruta: filtro.ruta, fecha: filtro.dia })
      if (n === pedidoCandidatas) candidatas = r.items
    } catch (e) {
      if (n === pedidoCandidatas) error = textoDeError(e)
    } finally {
      if (n === pedidoCandidatas) cargandoCandidatas = false
    }
  }

  /** Primero la salida (su empresa es el filtro inicial) y las empresas para elegir. */
  async function cargarBuscador() {
    await Promise.all([salida ? null : cargarSalida(), cargarOpciones()])
    await cargarCandidatas()
  }

  let pedidoVista = 0
  async function cargarVista() {
    const n = ++pedidoVista
    vista = null
    plan = null
    seleccion = new Set()
    conflictos = new Set()
    if (!destinoId) return
    cargando = true
    error = ''
    try {
      const v = await fetchVistaTraslado(salidaId, modo, destinoId)
      if (n !== pedidoVista) return
      vista = v
      plan = inicial(v)
    } catch (e) {
      if (n === pedidoVista) error = textoDeError(e)
    } finally {
      if (n === pedidoVista) cargando = false
    }
  }

  // Una salida elegida que los filtros dejan fuera (abierta por la URL, de otra empresa): se busca en su empresa.
  $effect(() => {
    const v = vista
    if (v?.modo !== 'salida' || cargandoCandidatas || filtro.empresa === undefined) return
    if (candidatas.some((c) => c.id === v.destino.salidaId)) return
    const empresa = v.destino.empresa?.id ?? null
    if (filtro.empresa === empresa && !filtro.ruta && !filtro.dia) return
    untrack(() => {
      filtro = { empresa, ruta: null, dia: null }
      void cargarCandidatas()
    })
  })

  function direccion(m: ModoTraslado, id: number | null) {
    const q = new URLSearchParams({ modo: m })
    if (id) q.set(m, String(id))
    return `${page.url.pathname}?${q}`
  }

  function cambiarModo(m: ModoTraslado) {
    modo = m
    destinoId = null
    void goto(direccion(m, null), { replace: true })
    void (m === 'bus' ? cargarOpciones() : cargarBuscador())
    void cargarVista()
  }

  function elegirDestino(id: number | null) {
    destinoId = id
    void goto(direccion(modo, id), { replace: true })
    void cargarVista()
  }

  // Al entrar (o al cambiar de salida): el modo y el destino salen de la dirección.
  let cargadaPara = 0
  $effect(() => {
    const id = salidaId
    if (id === cargadaPara) return
    cargadaPara = id
    untrack(() => {
      const q = page.url.searchParams
      modo = q.get('modo') === 'salida' || q.get('salida') ? 'salida' : 'bus'
      destinoId = Number(q.get(modo)) || null
      guardado = null
      salida = null
      filtro = { empresa: undefined, ruta: null, dia: null }
      void (modo === 'bus' ? Promise.all([cargarSalida(), cargarOpciones()]) : cargarBuscador())
      void cargarVista()
    })
  })

  // —— Elegir y mover ——
  const clave = (l: Lugar) => `${l.lado}:${l.asiento}`
  const desdeClave = (k: string): Lugar => {
    const [lado, asiento] = k.split(':')
    return { lado: lado as Lado, asiento: Number(asiento) }
  }

  /** Boletos de los asientos elegidos. */
  const seleccionados = $derived(vista && plan ? [...seleccion].flatMap((k) => boletosEn(vista!, plan!, desdeClave(k)).map((b) => b.id)) : [])
  const hayEnOrigen = $derived(!!vista && !!plan && boletos(vista).some((b) => plan!.get(b.id)?.lado === 'origen'))
  /** Los boletos del asiento elegido, si es uno solo. */
  const detalle = $derived<BoletoTraslado[]>(seleccion.size === 1 && vista && plan ? boletosEn(vista, plan, desdeClave([...seleccion][0]!)) : [])

  function aplicar(nuevo: Plan) {
    plan = nuevo
    // Lo que se movió deja de marcarse como conflicto.
    const antes = inicial(vista!)
    conflictos = new Set(
      [...conflictos].filter((id) => {
        const a = antes.get(id)!
        const b = nuevo.get(id)!
        return a.lado === b.lado && a.asiento === b.asiento
      }),
    )
  }

  function tocar(l: Lugar) {
    if (guardado || !vista || !plan || arrastre.fueArrastre()) return
    const k = clave(l)
    if (boletosEn(vista, plan, l).length > 0) {
      const s = new Set(seleccion)
      if (s.has(k)) s.delete(k)
      else s.add(k)
      seleccion = s
      return
    }
    if (reservadoEn(vista, l)) {
      avisos.info('Ese asiento está apartado en la página web: la compra está en curso y no se mueve.')
      return
    }
    if (!seleccion.size) return
    if (seleccion.size > 1) {
      avisos.aviso('Para colocar a mano, elige un solo asiento o usa «Mover».')
      return
    }
    colocarDesde(desdeClave([...seleccion][0]!), l)
  }

  function colocarDesde(desde: Lugar, hacia: Lugar) {
    const ids = boletosEn(vista!, plan!, desde).map((b) => b.id)
    const r = colocar(vista!, plan!, ids, hacia)
    if (!r.ok) {
      avisos.aviso(r.motivo)
      return
    }
    aplicar(r.plan)
    seleccion = new Set()
  }

  const arrastre = new Arrastre((desde, hacia) => {
    if (!guardado) colocarDesde(desde, hacia)
  })
  onDestroy(arrastre.terminar)
  const numeroArrastrado = $derived(arrastre.arrastrando && vista ? (asientoEn(vista, arrastre.arrastrando)?.numero ?? '') : '')

  function alternarTodos() {
    if (seleccion.size) {
      seleccion = new Set()
      return
    }
    seleccion = new Set(boletos(vista!).flatMap((b) => (plan!.get(b.id)?.lado === 'origen' ? [clave(plan!.get(b.id)!)] : [])))
  }

  function moverPorPosicion() {
    const p = porPosicion(vista!, plan!, seleccionados.length ? seleccionados : undefined)
    aplicar(p.plan)
    conflictos = new Set([...conflictos, ...p.conflictos])
    seleccion = new Set()
    if (p.conflictos.length) avisos.aviso(`${plural(p.movidos.length, 'boleto movido', 'boletos movidos')}. ${plural(p.conflictos.length, 'no cupo', 'no cupieron')} en su lugar y ${p.conflictos.length === 1 ? 'quedó marcado' : 'quedaron marcados'} con «!»: pásalos a mano.`)
    else if (p.movidos.length) avisos.exito(`${plural(p.movidos.length, 'boleto movido', 'boletos movidos')}.`)
  }

  function deshacer() {
    plan = inicial(vista!)
    seleccion = new Set()
    conflictos = new Set()
  }

  // —— Resumen y guardar ——
  const cambios = $derived(vista && plan ? cambiados(vista, plan) : [])
  const faltan = $derived(vista && plan ? pendientes(vista, plan) : [])
  const otraEmpresa = $derived(!!vista && entreEmpresas(vista))
  const partidas = $derived(vista && plan ? ventasPartidas(vista, plan) : [])
  const enLegado = $derived(vista?.sincronizacion ? boletos(vista).filter((b) => b.legado).length : 0)

  function lugarTexto(l: Lugar, b: BoletoTraslado): string {
    const v = vista!
    const numero = asientoEn(v, l)?.numero ?? b.numero
    return v.modo === 'salida' ? `${numero} (salida ${v[l.lado].salidaId})` : `${numero}${l.lado === 'origen' ? ` (bus ${v.origen.bus.codigo})` : ''}`
  }

  const filasCambio = $derived.by(() => {
    if (!vista || !plan) return []
    const antes = inicial(vista)
    const sinLugar = new Set(faltan.map((b) => b.id))
    return [...cambios, ...faltan.filter((b) => !cambios.includes(b))]
      .map((b) => ({ boleto: b, pendiente: sinLugar.has(b.id), antes: lugarTexto(antes.get(b.id)!, b), ahora: sinLugar.has(b.id) ? 'sin lugar' : lugarTexto(plan!.get(b.id)!, b) }))
      .sort((a, b) => a.boleto.numero - b.boleto.numero)
  })

  const motivoNoGuardar = $derived.by(() => {
    const v = vista
    if (!v) return null
    if (v.choque) return 'El bus nuevo está en otro viaje a esa hora.'
    if (faltan.length) return `${faltan.length === 1 ? 'Falta 1 boleto' : `Faltan ${faltan.length} boletos`} por pasar al bus nuevo.`
    if (!modoBus && !cambios.length) return 'Todavía no hay cambios.'
    if (partidas.length) return `A otra empresa pasan juntos todos los boletos de una venta: ${partidas.length > 1 ? `las ventas ${partidas.join(', ')} quedarían repartidas` : `la venta ${partidas[0]} quedaría repartida`}.`
    return null
  })

  const resumenGuardar = $derived.by(() => {
    if (!vista || !plan) return ''
    const renumerados = cambios.filter((b) => asientoEn(vista!, plan!.get(b.id)!)?.numero !== b.numero).length
    const refactura = ventasQueCambian(vista, plan).length
    const numeros = `${plural(renumerados, 'cambia', 'cambian')} de número de asiento.`
    if (modoBus) return `La salida pasa al bus ${vista.destino.bus.codigo} con ${plural(cambios.length, 'boleto', 'boletos')}; ${numeros}`
    return (
      `${plural(cambios.length, 'boleto cambia', 'boletos cambian')} de lugar entre las salidas ${vista.origen.salidaId} y ${vista.destino.salidaId}; ${numeros}` +
      (refactura ? ` La factura de ${plural(refactura, 'venta', 'ventas')} se anula y se emite de nuevo por la otra empresa.` : '')
    )
  })

  async function guardar() {
    guardando = true
    try {
      const r = await guardarTraslado(salidaId, pedido(vista!, plan!))
      guardado = r
      confirmar = false
      seleccion = new Set()
      conflictos = new Set()
      avisos.exito(`Traslado guardado: ${plural(r.movidos, 'boleto', 'boletos')}.`)
      const fallidas = r.facturas.filter((f) => f.error)
      if (fallidas.length)
        avisos.aviso(
          `La factura nueva de ${fallidas.length > 1 ? 'las ventas' : 'la venta'} ${fallidas.map((f) => f.venta).join(', ')} no salió (${fallidas[0]!.error}). Quedó por certificar y se reintenta sola.`,
        )
      else if (r.facturas.length) avisos.info(`${plural(r.facturas.length, 'factura emitida', 'facturas emitidas')} de nuevo por la otra empresa.`)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      guardando = false
    }
  }

  async function informe() {
    if (!guardado) return
    generando = true
    // La pestaña se abre antes de esperar: después, el navegador la bloquearía.
    const pestana = window.open('', '_blank')
    try {
      const url = URL.createObjectURL(await fetchInformeTraslado(guardado.traslado))
      if (pestana) pestana.location.href = url
      else window.location.assign(url)
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      pestana?.close()
      avisos.error('No se pudo generar el informe.')
    } finally {
      generando = false
    }
  }

  const volverA = $derived(enlace('salidas') ?? '/salidas')
</script>

<svelte:head><title>Traslado de boletos</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-8 lg:px-8">
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0">
      <h1 class="letrero text-3xl font-bold">{guardado ? 'Traslado guardado' : 'Traslado de boletos'}</h1>
      {#if salida}
        <p class="text-sm text-tinta-2"><span class="first-letter:uppercase">{fechaLarga(salida.salida)}</span>, {salida.ruta.nombre}{salida.bus ? `, bus ${salida.bus.codigo}` : ''} (salida {salida.id})</p>
      {/if}
    </div>
    <Boton variante="quieto" tam="sm" icono="arrow-back" href={volverA}>Salidas</Boton>
  </header>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if !guardado && salida}
    <section class="flex flex-col gap-4 rounded-lg bg-realce p-4" aria-label="Qué hacer">
      <Segmentado opciones={MODOS} valor={modo} onelegir={cambiarModo} etiqueta="Qué hacer" class="self-start" />
      {#if modo === 'bus'}
        <label class="flex max-w-xl flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Bus nuevo</span>
          <select class={seleccionClase} value={destinoId ?? ''} disabled={!opciones} onchange={(e) => elegirDestino(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">{buses.length ? 'Elige el bus' : 'No hay otro bus de la empresa con croquis'}</option>
            {#each buses as b (b.id)}<option value={b.id}>{etiquetaBus(b)}</option>{/each}
          </select>
          <span class="text-sm text-tinta-3">Puede tener otra distribución: los boletos se acomodan por posición y tú corriges lo que haga falta.</span>
        </label>
      {:else}
        <div class="grid gap-3 @xl:grid-cols-3">
          <label class="flex min-w-0 flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Empresa</span>
            <select
              class={seleccionClase}
              value={filtro.empresa ?? ''}
              onchange={(e) => {
                filtro.empresa = e.currentTarget.value ? Number(e.currentTarget.value) : null
                void cargarCandidatas()
              }}>
              <option value="">Todas</option>
              {#each opciones?.empresas ?? [] as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
            </select>
          </label>
          <div class="flex min-w-0 flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2" id="tr-ruta">Ruta</span>
            <div class="flex gap-1">
              <div class="min-w-0 flex-1">
                <RutaSelect
                  valor={filtro.ruta}
                  vacio="Todas las rutas"
                  onelegir={(r) => {
                    filtro.ruta = r.id
                    void cargarCandidatas()
                  }} />
              </div>
              {#if filtro.ruta}
                <button
                  type="button"
                  class="grid size-10 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-papel"
                  aria-label="Quitar el filtro de ruta"
                  onclick={() => {
                    filtro.ruta = null
                    void cargarCandidatas()
                  }}><Icono nombre="close" /></button>
              {/if}
            </div>
          </div>
          <label class="flex min-w-0 flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Día</span>
            <input
              type="date"
              class={control}
              value={filtro.dia ?? ''}
              onchange={(e) => {
                filtro.dia = e.currentTarget.value || null
                void cargarCandidatas()
              }} />
          </label>
        </div>
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Salida a la que se pasan</span>
          <select class={seleccionClase} value={destinoId ?? ''} aria-busy={cargandoCandidatas} onchange={(e) => elegirDestino(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">{cargandoCandidatas ? 'Buscando salidas…' : candidatas.length ? 'Elige la salida' : 'No hay salidas con esos filtros'}</option>
            {#each candidatas as s (s.id)}<option value={s.id}>{etiquetaCandidata(s)}</option>{/each}
          </select>
          <span class="text-sm text-tinta-3">Sin día, se buscan cerca de la fecha de esta salida. «Compatibles» cuenta los boletos de aquí que también viajan en ella.</span>
        </label>
      {/if}
    </section>
  {/if}

  {#if cargando}
    <div class="grid gap-6 @4xl:grid-cols-2">{#each { length: 2 } as _, i (i)}<div class="h-96 animate-pulse rounded-lg bg-realce"></div>{/each}</div>
  {:else if vista && plan}
    {#if guardado}
      <p class="rounded-md bg-jade-suave p-4 text-sm text-jade" role="status">
        Se trasladaron {plural(guardado.movidos, 'boleto', 'boletos')}. Genera el informe para avisarle a cada pasajero su asiento nuevo.
      </p>
    {:else}
      {#if vista.choque}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">
          El bus {vista.destino.bus.codigo} está en otro viaje a esa hora: la salida {vista.choque.id} ({vista.choque.ruta}, {fechaLarga(vista.choque.fecha)}).
        </p>
      {/if}
      {#if enLegado}
        <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">
          {plural(enLegado, 'boleto está', 'boletos están')} también en el sistema anterior. Mientras la sincronización esté encendida, solo pueden quedar en el mismo número de asiento y la misma salida.
        </p>
      {/if}
      {#if modoBus && !vista.origen.boletos.length}
        <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">La salida no tiene boletos vendidos: al guardar solo cambia el bus.</p>
      {/if}
      {#if otraEmpresa}
        <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">
          Las salidas son de empresas distintas ({vista.origen.empresa?.nombre ?? 'sin empresa'} y {vista.destino.empresa?.nombre ?? 'sin empresa'}). Cada venta pasa con todos sus boletos y, al guardar, su factura se anula y se emite de nuevo por la otra empresa.
        </p>
      {/if}
    {/if}

    <div class="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-linea bg-anden/95 px-4 py-2 backdrop-blur lg:-mx-8 lg:px-8" role="toolbar" aria-label="Acciones del traslado">
      {#if !guardado}
        <Boton tam="sm" variante="normal" icono={seleccion.size ? 'deselect' : 'select-all'} disabled={!hayEnOrigen && !seleccion.size} onclick={alternarTodos}>
          {seleccion.size ? `Quitar la selección (${seleccion.size})` : 'Elegir todos'}
        </Boton>
        <Boton tam="sm" variante="normal" icono="arrow-forward" disabled={!hayEnOrigen} title="Pasa al otro bus por posición; los que no caben quedan marcados con «!»" onclick={moverPorPosicion}>
          {seleccionados.length ? `Mover ${seleccionados.length}` : 'Mover todos'}
        </Boton>
        <Boton tam="sm" variante="quieto" icono="undo" disabled={!cambios.length} onclick={deshacer}>Deshacer</Boton>
        <span class="mx-1 hidden h-6 w-px bg-linea-2 @2xl:block" aria-hidden="true"></span>
        <Boton tam="sm" variante="principal" icono="save-outline" disabled={!!motivoNoGuardar} ocupado={guardando} title={motivoNoGuardar ?? undefined} onclick={() => (confirmar = true)}>Guardar</Boton>
        {#if motivoNoGuardar}<span class="text-sm text-tinta-3">{motivoNoGuardar}</span>{/if}
      {:else}
        <Boton tam="sm" variante="principal" icono="picture-as-pdf-outline" ocupado={generando} onclick={informe}>Generar informe</Boton>
      {/if}
    </div>

    {#if !guardado}
      <p class="text-sm text-tinta-3">Toca un asiento ocupado para elegirlo y luego uno libre para ponerlo ahí. También puedes arrastrarlo; si lo sueltas sobre uno ocupado, intercambian.</p>
    {/if}

    <div class="grid grid-cols-1 items-start gap-8 @4xl:grid-cols-2">
      {#each LADOS as l (l)}
        <CroquisTraslado
          {vista}
          {plan}
          lado={l}
          titulo={tituloLado(l)}
          {seleccion}
          {conflictos}
          arrastrando={arrastre.arrastrando}
          sobre={arrastre.sobre}
          editable={!guardado}
          ontocar={tocar}
          onarrastrar={(e, lugar) => arrastre.iniciar(e, lugar)} />
      {/each}
    </div>

    {#if detalle.length}
      <section class="flex flex-col gap-2 rounded-lg border border-linea p-4" aria-label="Asiento elegido">
        <h2 class="font-semibold">Asiento elegido</h2>
        <ul class="flex flex-col gap-1 text-sm">
          {#each detalle as b (b.id)}
            <li><strong>{b.pasajero}</strong>, {b.trayecto} <span class="text-tinta-3">(boleto {b.id}, venta {b.venta}{b.documento ? `, ${b.documento}` : ''})</span></li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if filasCambio.length}
      <section class="flex flex-col gap-3" aria-labelledby="tr-cambios">
        <h2 id="tr-cambios" class="font-semibold">
          {guardado ? 'Trasladados' : 'Cambios'} <span class="text-tinta-3 tabular-nums">{cambios.length}</span>
          {#if faltan.length}<span class="ml-2 font-normal text-rojo">{faltan.length} sin lugar en el bus nuevo</span>{/if}
        </h2>
        <ul class="grid grid-cols-1 gap-x-8 gap-y-1.5 text-sm @2xl:grid-cols-2">
          {#each filasCambio as c (c.boleto.id)}
            <li class="flex min-w-0 items-baseline gap-3">
              <span class="shrink-0 tabular-nums {c.pendiente ? 'text-rojo' : ''}">{c.antes} <Icono nombre="arrow-forward" tam={14} class="align-middle text-tinta-3" /> <span class={c.pendiente ? '' : 'font-semibold'}>{c.ahora}</span></span>
              <span class="min-w-0 truncate text-tinta-2">{c.boleto.pasajero}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {:else if !error && salida && !destinoId}
    <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-center">
      <Icono nombre="swap-horiz" tam={32} class="text-tinta-3" />
      <p class="text-tinta-2">{modo === 'bus' ? 'Elige el bus nuevo para ver los dos croquis.' : 'Elige la salida a la que se pasan los pasajeros.'}</p>
    </div>
  {/if}
</div>

{#if arrastre.arrastrando}
  <div class="fantasma letrero" style:left="{arrastre.puntero.x}px" style:top="{arrastre.puntero.y}px" aria-hidden="true">{numeroArrastrado}</div>
{/if}

{#if confirmar && vista}
  <Confirmar
    titulo={modoBus ? `Cambiar al bus ${vista.destino.bus.codigo}` : `Trasladar ${plural(cambios.length, 'boleto', 'boletos')}`}
    accion={modoBus ? 'Cambiar el bus' : 'Trasladar'}
    ocupado={guardando}
    onaceptar={guardar}
    oncerrar={() => (confirmar = false)}>
    <p>{resumenGuardar}</p>
  </Confirmar>
{/if}

<style>
  .fantasma {
    position: fixed;
    z-index: 60;
    display: grid;
    place-items: center;
    min-width: 2.4rem;
    height: 2.4rem;
    padding: 0 0.45rem;
    border-radius: 0.6rem;
    transform: translate(-50%, -120%);
    background: var(--jade);
    color: var(--sobre-jade);
    font-weight: 700;
    pointer-events: none;
    box-shadow: 0 10px 24px -10px oklch(0 0 0 / 0.55);
  }
</style>
