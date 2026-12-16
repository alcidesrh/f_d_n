<script lang="ts">
  /**
   * Encomiendas: buscar las registradas y operar sobre una. Arriba, los
   * filtros (se aplican al cambiar; el texto, al dejar de escribir) y dos
   * atajos de la estación: lo que está en su bodega y lo que espera ser
   * entregado ahí. Al centro, la lista paginada en el servidor: tabla en
   * pantallas anchas y fichas en las angostas. Un clic elige una; abajo, fija,
   * la barra con sus acciones, cada una con el motivo si no se puede.
   * `?id=` abre esa encomienda.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { DropdownMenu } from 'bits-ui'
  import { onDestroy, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import AnularDialogo from '#lib/encomienda/AnularDialogo.svelte'
  import ConsultarDialogo from '#lib/encomienda/ConsultarDialogo.svelte'
  import DesembarcarDialogo from '#lib/encomienda/DesembarcarDialogo.svelte'
  import EmbarcarDialogo from '#lib/encomienda/EmbarcarDialogo.svelte'
  import EntregarDialogo from '#lib/encomienda/EntregarDialogo.svelte'
  import EstadoEncomienda from '#lib/encomienda/EstadoEncomienda.svelte'
  import { fetchContextoEncomienda, fetchEncomienda, fetchEncomiendas } from '#lib/encomienda/api.ts'
  import { ESTADOS, MODALIDADES, aQuery, disponibilidad, etiquetaEstado, etiquetaModalidad, filtroInicial, type AccionEncomienda, type FiltroEncomiendas } from '#lib/dominio/encomienda/reglas.ts'
  import type { ContextoEncomienda, EstadoEncomienda as Estado, FilaEncomienda, PaginaEncomiendas } from '#lib/dominio/encomienda/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { imprimirGuias, imprimirRecibo } from '#lib/impresion/encomienda.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion as selectClase } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'

  interface Accion {
    accion: AccionEncomienda
    etiqueta: string
    icono: string
    ayuda: string
    peligro?: boolean
  }
  const ACCIONES: Accion[][] = [
    [
      { accion: 'consultar', etiqueta: 'Consultar', icono: 'visibility-outline', ayuda: 'Ver todos los datos de la encomienda' },
      { accion: 'recibo', etiqueta: 'Recibo', icono: 'receipt-long-outline', ayuda: 'Reimprimir el recibo' },
      { accion: 'guias', etiqueta: 'Guías', icono: 'label-outline', ayuda: 'Reimprimir las guías de los bultos' },
      { accion: 'bitacora', etiqueta: 'Bitácora', icono: 'history', ayuda: 'Quién hizo qué con la encomienda' },
    ],
    [
      { accion: 'embarcar', etiqueta: 'Embarcar', icono: 'upload', ayuda: 'Subirla a una salida' },
      { accion: 'desembarcar', etiqueta: 'Desembarcar', icono: 'download', ayuda: 'Bajarla del bus en esta estación' },
      { accion: 'entregar', etiqueta: 'Entregar', icono: 'handshake-outline', ayuda: 'Dársela a quien la retira, y cobrarla si es por cobrar' },
    ],
    [{ accion: 'anular', etiqueta: 'Anular', icono: 'cancel-outline', ayuda: 'Anularla, con su factura, si no ha viajado', peligro: true }],
  ]
  const SIN_PERMISOS = { ver: false, registrar: false, interna: false, embarcar: false, entregar: false, anular: false, especiales: false, sinFactura: false }
  const CERRADAS: Estado[] = ['entregada', 'anulada']

  let contexto = $state.raw<ContextoEncomienda | null>(null)
  let datos = $state.raw<PaginaEncomiendas | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let filtro = $state<FiltroEncomiendas>(filtroInicial())
  let aplicado = $state<FiltroEncomiendas>(filtroInicial())
  let pagina = $state(1)
  let porPagina = $state(25)
  let masFiltros = $state(false)
  let elegida = $state.raw<FilaEncomienda | null>(null)
  let ocupado = $state<AccionEncomienda | null>(null)
  type Dialogo = { tipo: 'consultar' | 'bitacora'; id: number } | { tipo: 'embarcar' | 'desembarcar' | 'entregar' | 'anular'; fila: FilaEncomienda }
  let dialogo = $state.raw<Dialogo | null>(null)
  let bitacoraDe = $state<number | null>(null)

  const aqui = $derived(contexto?.estacion ?? null)
  const acciones = $derived(disponibilidad(elegida, contexto?.permisos ?? SIN_PERMISOS, aqui?.id ?? null))
  const activos = $derived(JSON.stringify(filtro) !== JSON.stringify(filtroInicial()))
  const enMasFiltros = $derived([filtro.origen, filtro.destino, filtro.ubicacion, filtro.desde].filter((v) => v !== null).length + (filtro.modalidad ? 1 : 0))
  const propio = $derived(acceso.estacionTrabajo?.departamento ?? null)

  // —— Filtros ——
  let espera: ReturnType<typeof setTimeout> | undefined
  function aplicar() {
    clearTimeout(espera)
    if (filtro.desde && !filtro.hasta) filtro.hasta = filtro.desde
    const nuevo = $state.snapshot(filtro)
    if (JSON.stringify(nuevo) === JSON.stringify($state.snapshot(aplicado))) return
    aplicado = nuevo
    pagina = 1
  }
  function aplicarLuego() {
    clearTimeout(espera)
    espera = setTimeout(aplicar, 450)
  }
  onDestroy(() => clearTimeout(espera))
  function limpiar() {
    filtro = filtroInicial()
    aplicar()
  }
  function alternarEstado(e: Estado) {
    filtro.estados = filtro.estados.includes(e) ? filtro.estados.filter((x) => x !== e) : ESTADOS.map((x) => x.valor).filter((x) => x === e || filtro.estados.includes(x))
    aplicar()
  }
  /** Lo que está en la bodega de esta estación, y lo que espera ser entregado aquí. */
  function atajo(cual: 'bodega' | 'entregar') {
    const id = aqui?.id ?? null
    filtro = { ...filtroInicial(), ubicacion: id, ...(cual === 'bodega' ? { estados: ['recibida', 'desembarcada'] } : { destino: id, estados: ['desembarcada'] }) }
    aplicar()
  }
  const atajoActivo = (cual: 'bodega' | 'entregar') =>
    !!aqui && filtro.ubicacion === aqui.id && !filtro.q && (cual === 'bodega' ? filtro.estados.join() === 'recibida,desembarcada' && !filtro.destino : filtro.estados.join() === 'desembarcada' && filtro.destino === aqui.id)

  // —— Datos ——
  const consulta = $derived(aQuery(aplicado, pagina, porPagina))
  let pedido = 0
  async function cargar() {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const r = await fetchEncomiendas(consulta)
      if (n !== pedido) return
      datos = r
      if (elegida) elegida = r.items.find((x) => x.id === elegida!.id) ?? null
    } catch (e) {
      if (n === pedido) error = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver encomiendas.' : textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void consulta
    untrack(cargar)
  })
  $effect(() => {
    fetchContextoEncomienda().then(
      (c) => (contexto = c),
      () => (contexto = null),
    )
  })

  // `?id=` busca esa encomienda y la abre.
  $effect(() => {
    const id = Number(new URLSearchParams(urlActual().search).get('id'))
    untrack(() => {
      if (!Number.isInteger(id) || id <= 0) return
      filtro = { ...filtroInicial(), q: String(id) }
      aplicar()
      dialogo = { tipo: 'consultar', id }
    })
  })

  function elegir(f: FilaEncomienda) {
    elegida = elegida?.id === f.id ? null : f
  }
  function teclaFila(e: KeyboardEvent, f: FilaEncomienda) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      elegir(f)
    }
  }

  async function ejecutar(accion: AccionEncomienda) {
    const f = elegida
    if (!f || !acciones[accion].habilitada) return
    switch (accion) {
      case 'consultar':
      case 'bitacora':
        dialogo = { tipo: accion, id: f.id }
        break
      case 'recibo':
      case 'guias':
        ocupado = accion
        try {
          const d = await fetchEncomienda(f.id)
          await (accion === 'recibo' ? imprimirRecibo(d) : imprimirGuias(d))
        } catch (e) {
          avisos.error(textoDeError(e) || 'No se pudo imprimir.')
        } finally {
          ocupado = null
        }
        break
      default:
        dialogo = { tipo: accion, fila: f }
    }
  }
  function cerrarDialogo() {
    if (dialogo?.tipo === 'consultar' && urlActual().searchParams.has('id')) void goto('/encomiendas', { replace: true, shallow: true })
    dialogo = null
  }

  const totalPaginas = $derived(datos ? Math.max(1, Math.ceil(datos.total / porPagina)) : 1)
  const irA = (n: number) => (pagina = Math.min(totalPaginas, Math.max(1, n)))

  // —— Textos ——
  const cuando = (iso: string) => `${fecha(iso)} ${hora(iso)}`
  function donde(e: FilaEncomienda): string {
    if (e.ubicacion) return `Bodega de ${e.ubicacion.nombre}`
    if (e.salida && (e.estado === 'embarcada' || e.estado === 'transito')) return `Bus${e.salida.bus ? ` ${e.salida.bus}` : ''}, sale ${cuando(e.salida.fecha)}`
    return etiquetaEstado(e.estado)
  }
  const cobro = (e: FilaEncomienda) => (e.modalidad === 'interna' ? 'Sin cobro' : e.total.texto)
  const modalidad = (e: FilaEncomienda) => (e.porCobrar ? 'Por cobrar' : etiquetaModalidad(e.modalidad))
  const chip = (activa: boolean) => `h-8 rounded-full border px-3 text-sm transition-colors ${activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}`
</script>

<svelte:head><title>Encomiendas · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Encomiendas</h1>
      <p class="text-sm text-tinta-2" aria-live="polite">
        {#if datos}{datos.total.toLocaleString('es-GT')} {datos.total === 1 ? 'encomienda' : 'encomiendas'}{aqui ? `, trabajas en ${aqui.nombre}` : ''}{:else if cargando}Buscando…{/if}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      {#if activos}<Boton variante="quieto" tam="sm" icono="filter-alt-off-outline" onclick={limpiar}>Quitar los filtros</Boton>{/if}
      {#if contexto?.permisos.registrar}<Boton variante="principal" icono="add" href={enlace('encomienda-registrar') ?? undefined}>Registrar encomienda</Boton>{/if}
    </div>
  </header>

  <!-- Filtros -->
  <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3 @3xl:p-4" aria-label="Filtros">
    <div class="flex flex-wrap items-end gap-3">
      <label class="flex min-w-56 flex-1 flex-col gap-1.5 @3xl:max-w-sm">
        <span class="text-sm font-medium text-tinta-2">Código o cliente</span>
        <span class="relative">
          <Icono nombre="barcode-scanner" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
          <input class="{control} pl-9" placeholder="Código, nombre o NIT" value={filtro.q} oninput={(e) => ((filtro.q = e.currentTarget.value), aplicarLuego())} onkeydown={(e) => e.key === 'Enter' && aplicar()} />
        </span>
      </label>
      {#if aqui}
        <div class="flex flex-wrap items-center gap-2 pb-1">
          <button type="button" class="{chip(atajoActivo('bodega'))} inline-flex items-center gap-1.5" aria-pressed={atajoActivo('bodega')} onclick={() => (atajoActivo('bodega') ? limpiar() : atajo('bodega'))}><Icono nombre="warehouse-outline" tam={16} />En mi bodega</button>
          <button type="button" class="{chip(atajoActivo('entregar'))} inline-flex items-center gap-1.5" aria-pressed={atajoActivo('entregar')} onclick={() => (atajoActivo('entregar') ? limpiar() : atajo('entregar'))}><Icono nombre="move-to-inbox-outline" tam={16} />Por entregar aquí</button>
        </div>
      {/if}
      <button type="button" class="mb-1 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm text-tinta-2 hover:bg-realce" aria-expanded={masFiltros} aria-controls="mas-filtros" onclick={() => (masFiltros = !masFiltros)}>
        <Icono nombre="tune" tam={17} />Más filtros{#if enMasFiltros}<span class="grid size-5 place-items-center rounded-full bg-jade text-xs font-semibold text-sobre-jade">{enMasFiltros}</span>{/if}
        <Icono nombre={masFiltros ? 'expand-less' : 'expand-more'} tam={17} />
      </button>
    </div>

    <fieldset>
      <legend class="mb-1.5 text-sm font-medium text-tinta-2">Estado</legend>
      <div class="flex flex-wrap gap-1.5">
        {#each ESTADOS as e (e.valor)}
          <button type="button" class={chip(filtro.estados.includes(e.valor))} aria-pressed={filtro.estados.includes(e.valor)} onclick={() => alternarEstado(e.valor)}>{e.etiqueta}</button>
        {/each}
      </div>
    </fieldset>

    {#if masFiltros}
      <div id="mas-filtros" class="flex flex-col gap-4 border-t border-linea pt-3">
        <div class="grid gap-3 @2xl:grid-cols-3">
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Sale de</span>
            <EstacionSelect valor={filtro.origen} estaciones={contexto?.estaciones ?? []} {propio} oncambio={(id) => ((filtro.origen = id), aplicar())} />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Va a</span>
            <EstacionSelect valor={filtro.destino} estaciones={contexto?.estaciones ?? []} {propio} oncambio={(id) => ((filtro.destino = id), aplicar())} />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">En la bodega de</span>
            <EstacionSelect valor={filtro.ubicacion} estaciones={contexto?.estaciones ?? []} {propio} vacio="Cualquiera" oncambio={(id) => ((filtro.ubicacion = id), aplicar())} />
          </label>
        </div>
        <div class="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2" id="registrada">Registrada entre</span>
            <div class="flex items-center gap-2" role="group" aria-labelledby="registrada">
              <input type="date" class="{control} w-44" aria-label="Desde" value={filtro.desde ?? ''} onchange={(e) => ((filtro.desde = e.currentTarget.value || null), filtro.desde || (filtro.hasta = null), aplicar())} />
              <span class="text-tinta-3">y</span>
              <input type="date" class="{control} w-44" aria-label="Hasta" min={filtro.desde ?? undefined} disabled={!filtro.desde} value={filtro.hasta ?? ''} onchange={(e) => ((filtro.hasta = e.currentTarget.value || filtro.desde), aplicar())} />
            </div>
          </div>
          <fieldset>
            <legend class="mb-1.5 text-sm font-medium text-tinta-2">Modalidad</legend>
            <div class="flex flex-wrap gap-1.5">
              {#each MODALIDADES as m (m.valor)}
                <button type="button" class={chip(filtro.modalidad === m.valor)} aria-pressed={filtro.modalidad === m.valor} title={m.ayuda} onclick={() => ((filtro.modalidad = filtro.modalidad === m.valor ? null : m.valor), aplicar())}>{m.etiqueta}</button>
              {/each}
            </div>
          </fieldset>
        </div>
      </div>
    {/if}
  </section>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

  <div class="relative" aria-busy={cargando}>
    {#if cargando && datos}<div class="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-jade"></div>{/if}

    {#if datos && !datos.items.length}
      <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-center">
        <Icono nombre="inventory-2-outline" tam={32} class="text-tinta-3" />
        <p class="font-medium">Ninguna encomienda coincide con estos filtros.</p>
        {#if activos}<Boton variante="quieto" tam="sm" onclick={limpiar}>Quitar los filtros</Boton>{/if}
      </div>
    {:else if !datos && cargando}
      <div class="flex flex-col gap-2">{#each { length: 6 } as _, i (i)}<div class="h-14 animate-pulse rounded-md bg-realce"></div>{/each}</div>
    {:else if datos}
      <!-- Ancho: tabla -->
      <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @5xl:block">
        <table class="w-full border-collapse text-sm">
          <thead class="border-b border-linea text-left text-tinta-2">
            <tr>
              <th scope="col" class="px-3 py-2.5 font-medium">Código</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Trayecto</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Dónde está</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Manda y recibe</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Contenido</th>
              <th scope="col" class="px-3 py-2.5 text-right font-medium">Cobro</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {#each datos.items as e (e.id)}
              {@const sel = elegida?.id === e.id}
              <tr tabindex="0" aria-selected={sel} class="cursor-pointer border-b border-linea last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jade {sel ? 'bg-jade-suave' : 'hover:bg-realce/60'} {CERRADAS.includes(e.estado) ? 'text-tinta-3' : ''}" onclick={() => elegir(e)} onkeydown={(k) => teclaFila(k, e)}>
                <td class="px-3 py-2">
                  <div class="font-semibold tabular-nums">{e.codigo}</div>
                  <div class="text-xs whitespace-nowrap text-tinta-3">{cuando(e.creada)}</div>
                </td>
                <td class="max-w-56 px-3 py-2">
                  <div class="truncate font-medium">{e.origen.nombre} → {e.destino.nombre}</div>
                  <div class="truncate text-xs text-tinta-3">{e.empresa.alias ?? e.empresa.nombre}{e.ruta ? `, ${e.ruta.nombre}` : ''}</div>
                </td>
                <td class="max-w-52 truncate px-3 py-2 text-tinta-2">{donde(e)}</td>
                <td class="max-w-60 px-3 py-2">
                  <div class="truncate">{e.remitente.nombre}</div>
                  <div class="truncate text-tinta-2">para {e.destinatario.nombre}</div>
                </td>
                <td class="max-w-64 px-3 py-2">
                  <div class="truncate" title={e.contenido}>{e.contenido}</div>
                  <div class="text-xs text-tinta-3">{e.bultos} {e.bultos === 1 ? 'bulto' : 'bultos'}</div>
                </td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  <div class="tabular-nums">{cobro(e)}</div>
                  <div class="text-xs {e.porCobrar ? 'font-semibold text-ambar' : 'text-tinta-3'}">{modalidad(e)}</div>
                </td>
                <td class="px-3 py-2"><EstadoEncomienda estado={e.estado} /></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Angosto: fichas -->
      <ul class="flex flex-col gap-2 @5xl:hidden">
        {#each datos.items as e (e.id)}
          {@const sel = elegida?.id === e.id}
          <li>
            <button type="button" aria-pressed={sel} class="flex w-full flex-col gap-1 rounded-md border p-3 text-left {sel ? 'border-jade bg-jade-suave' : 'border-linea bg-papel'} {CERRADAS.includes(e.estado) ? 'text-tinta-3' : ''}" onclick={() => elegir(e)}>
              <span class="flex items-center justify-between gap-2">
                <span class="font-semibold tabular-nums">{e.codigo}</span>
                <EstadoEncomienda estado={e.estado} />
              </span>
              <span class="truncate font-medium">{e.origen.nombre} → {e.destino.nombre}</span>
              <span class="truncate text-sm text-tinta-2">{donde(e)}</span>
              <span class="flex justify-between gap-2 text-sm">
                <span class="truncate">Para {e.destinatario.nombre}</span>
                <span class="shrink-0 tabular-nums {e.porCobrar ? 'font-semibold text-ambar' : ''}">{e.porCobrar ? `Cobrar ${e.total.texto}` : cobro(e)}</span>
              </span>
            </button>
          </li>
        {/each}
      </ul>

      <nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Páginas">
        <label class="flex items-center gap-2 text-sm text-tinta-2">
          Por página
          <select class="{selectClase} h-9 w-20" value={porPagina} onchange={(e) => ((porPagina = Number(e.currentTarget.value)), (pagina = 1))}>
            {#each contexto?.porPagina ?? [10, 25, 50, 100] as n (n)}<option value={n}>{n}</option>{/each}
          </select>
        </label>
        <div class="flex items-center gap-1">
          <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina <= 1} aria-label="Página anterior" onclick={() => irA(pagina - 1)}><Icono nombre="chevron-left" /></button>
          <span class="min-w-28 text-center text-sm tabular-nums">Página {pagina} de {totalPaginas}</span>
          <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina >= totalPaginas} aria-label="Página siguiente" onclick={() => irA(pagina + 1)}><Icono nombre="chevron-right" /></button>
        </div>
      </nav>
    {/if}
  </div>
</div>

{#if elegida}
  {@const f = elegida}
  <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-linea bg-papel/95 backdrop-blur lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]" role="toolbar" aria-label="Acciones de la encomienda elegida">
    <div class="@container mx-auto flex max-w-[100rem] items-center gap-3 px-4 py-2 lg:px-8">
      <div class="flex min-w-0 items-center gap-1">
        <span class="truncate"><span class="font-semibold tabular-nums">{f.codigo}</span> <span class="text-tinta-2">{f.origen.nombre} → {f.destino.nombre}</span></span>
        <button type="button" class="grid size-8 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Soltar la encomienda" title="Soltar la encomienda" onclick={() => (elegida = null)}><Icono nombre="close" tam={18} /></button>
      </div>
      <div class="ml-auto hidden items-center gap-1 @3xl:flex">
        {#each ACCIONES as grupo, gi (gi)}
          {#if gi > 0}<span class="mx-1 h-6 w-px bg-linea" aria-hidden="true"></span>{/if}
          {#each grupo as a (a.accion)}
            {@const e = acciones[a.accion]}
            {#if e.visible}
              <span title="{a.etiqueta}: {e.motivo ?? a.ayuda}">
                <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium disabled:pointer-events-none disabled:opacity-40 {a.peligro ? 'text-rojo hover:bg-rojo-suave' : 'text-tinta hover:bg-realce'}" disabled={!e.habilitada || ocupado === a.accion} onclick={() => ejecutar(a.accion)}>
                  {#if ocupado === a.accion}<span class="size-4 animate-spin rounded-full border-2 border-linea-2 border-t-jade"></span>{:else}<Icono nombre={a.icono} tam={18} />{/if}
                  <span class="hidden @6xl:inline">{a.etiqueta}</span>
                  {#if e.conAutorizacion}<Icono nombre="lock-outline" tam={14} class="opacity-60" />{/if}
                </button>
              </span>
            {/if}
          {/each}
        {/each}
      </div>
      <div class="ml-auto flex items-center gap-1 @3xl:hidden">
        <Boton tam="sm" icono="visibility-outline" onclick={() => ejecutar('consultar')}>Consultar</Boton>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger class="inline-flex h-8 items-center gap-1 rounded-md bg-tinta px-3 text-sm font-medium text-papel">Acciones<Icono nombre="expand-less" tam={18} /></DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content side="top" align="end" sideOffset={8} class="z-50 max-h-[70dvh] w-72 overflow-y-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
              {#each ACCIONES as grupo, gi (gi)}
                {#if gi > 0}<DropdownMenu.Separator class="my-1 h-px bg-linea" />{/if}
                {#each grupo as a (a.accion)}
                  {@const e = acciones[a.accion]}
                  {#if e.visible && a.accion !== 'consultar'}
                    <DropdownMenu.Item disabled={!e.habilitada || ocupado === a.accion} onSelect={() => ejecutar(a.accion)} class="flex cursor-default items-start gap-3 rounded-md px-3 py-2 text-sm outline-none data-disabled:opacity-45 data-highlighted:bg-realce {a.peligro ? 'text-rojo' : ''}">
                      <Icono nombre={a.icono} tam={19} class="mt-px" />
                      <span class="min-w-0 flex-1">
                        <span class="flex items-center gap-1 font-medium">{a.etiqueta}{#if e.conAutorizacion}<Icono nombre="lock-outline" tam={14} class="opacity-60" />{/if}</span>
                        <span class="block text-xs text-tinta-3">{e.motivo ?? a.ayuda}</span>
                      </span>
                    </DropdownMenu.Item>
                  {/if}
                {/each}
              {/each}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </div>
  </div>
{/if}

{#if dialogo?.tipo === 'consultar'}
  <ConsultarDialogo id={dialogo.id} onbitacora={(id) => (bitacoraDe = id)} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'bitacora'}
  <BitacoraDialogo tipo="encomienda" id={dialogo.id} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'embarcar'}
  <EmbarcarDialogo encomienda={dialogo.fila} onlisto={cargar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'desembarcar'}
  <DesembarcarDialogo encomienda={dialogo.fila} estacionUsuario={aqui} estaciones={contexto?.estaciones ?? []} onlisto={cargar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'entregar'}
  <EntregarDialogo encomienda={dialogo.fila} {contexto} onlisto={cargar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'anular'}
  <AnularDialogo encomienda={dialogo.fila} onlisto={cargar} oncerrar={cerrarDialogo} />
{/if}
{#if bitacoraDe !== null}
  <BitacoraDialogo tipo="encomienda" id={bitacoraDe} oncerrar={() => (bitacoraDe = null)} />
{/if}
