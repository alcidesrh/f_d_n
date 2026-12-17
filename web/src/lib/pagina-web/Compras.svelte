<script lang="ts">
  /**
   * Las compras de la página: por defecto las completadas, las más recientes
   * primero. Filtros rápidos (día de compra, estado y búsqueda) y «Más
   * filtros» (salida, empresa, origen y destino, ida y vuelta, factura,
   * tarjeta y monto). Los totales son de todo lo filtrado, no solo de la
   * página; marcando compras se suma además la selección. Cada compra tiene
   * su menú: ver, boleto, editar, reasignar, posponer, crear factura,
   * reenviar y anular.
   */
  import { untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import { boletosParaAnular, ESTADOS_COMPRA, estadoCompra, type AccionCompra } from '#lib/dominio/pagina-web/acciones.ts'
  import { aQuery, ESTADOS, filtroInicial, filtrosActivos, quetzales, sumaSeleccion, type FiltroCompras } from '#lib/dominio/pagina-web/filtro.ts'
  import type { CompraWeb, EstadoPago, PaginaCompras } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion as estiloSeleccion } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import { boletoPdf, fetchCompras, fetchOpcionesPagina, reemitirFactura, type OpcionesPagina } from './api.ts'
  import DetalleCompra from './DetalleCompra.svelte'
  import EditarCompra from './EditarCompra.svelte'
  import { SEVERIDAD_COMPRA } from './estado.ts'
  import MenuCompra from './MenuCompra.svelte'
  import PosponerCompra from './PosponerCompra.svelte'
  import ReenviarBoleto from './ReenviarBoleto.svelte'
  import ViajesCompra from './ViajesCompra.svelte'

  const hoy = new Date().toLocaleDateString('en-CA')
  let filtro = $state<FiltroCompras>(filtroInicial())
  let datos = $state.raw<PaginaCompras | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let masFiltros = $state(false)
  let texto = $state('')
  let elegidas = $state<number[]>([])
  let opciones = $state.raw<OpcionesPagina>({ empresas: [], estaciones: [], departamento: null })
  let dialogo = $state<{ tipo: 'ver' | 'editar' | 'posponer' | 'reenviar' | 'anular' | 'factura'; compra: CompraWeb } | null>(null)
  let facturando = $state(false)

  const activos = $derived(filtrosActivos(filtro))
  const visibles = $derived(datos?.items ?? [])
  const suma = $derived(sumaSeleccion(visibles.filter((c) => elegidas.includes(c.id))))
  const modificado = $derived(aQuery({ ...filtro, pagina: 1 }) !== aQuery(filtroInicial()) || !!texto.trim())
  const paginas = $derived(datos ? Math.max(1, Math.ceil(datos.total / datos.porPagina)) : 1)
  const todasElegidas = $derived(visibles.length > 0 && visibles.every((c) => elegidas.includes(c.id)))

  const fechaCorta = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const correoEnviado = (c: CompraWeb) => c.ventas[0]?.correoEnviado ?? null

  const ORDENES = [
    { id: 'creado', nombre: 'Compra' },
    { id: 'salida', nombre: 'Salida' },
    { id: 'monto', nombre: 'Monto' },
  ]

  const kpis = $derived.by(() => {
    const r = datos?.resumen
    if (!r) return []
    return [
      { etiqueta: 'Compras', valor: String(r.compras), nota: r.compras !== r.completadas ? `${r.completadas} completadas` : r.idaVuelta ? `${r.idaVuelta} de ida y vuelta` : '' },
      { etiqueta: 'Cobrado', valor: r.cobrado.texto, nota: 'de las completadas' },
      { etiqueta: 'Asientos', valor: String(r.asientos), nota: '' },
      { etiqueta: 'Promedio por compra', valor: r.promedioCompra.texto, nota: '' },
      { etiqueta: 'Promedio por asiento', valor: r.promedioAsiento.texto, nota: '' },
      { etiqueta: 'Recargo web incluido', valor: r.recargo.texto, nota: 'sobre la tarifa' },
    ]
  })

  function alternarEstado(e: EstadoPago) {
    filtro.estados = filtro.estados.includes(e) ? filtro.estados.filter((x) => x !== e) : [...filtro.estados, e]
  }

  function limpiarAvanzados() {
    const b = filtroInicial()
    Object.assign(filtro, { salidaDesde: b.salidaDesde, salidaHasta: b.salidaHasta, empresa: b.empresa, origen: b.origen, destino: b.destino, idaVuelta: b.idaVuelta, facturacion: b.facturacion, marca: b.marca, montoMinimo: b.montoMinimo, montoMaximo: b.montoMaximo })
  }

  function limpiar() {
    filtro = filtroInicial()
    texto = ''
  }

  // La búsqueda espera a que se deje de escribir.
  $effect(() => {
    const v = texto
    const t = setTimeout(() => (filtro.texto = v), 350)
    return () => clearTimeout(t)
  })

  // Cualquier cambio de filtro (salvo la página) vuelve a la primera.
  const sinPagina = $derived(aQuery({ ...filtro, pagina: 1 }))
  $effect(() => {
    void sinPagina
    untrack(() => (filtro.pagina = 1))
  })

  let pedido = 0
  async function cargar(query: string) {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const r = await fetchCompras(query)
      if (n !== pedido) return
      datos = r
      const ids = new Set(r.items.map((c) => c.id))
      elegidas = elegidas.filter((id) => ids.has(id))
    } catch (e) {
      if (n === pedido) error = e instanceof HttpError && e.status === 403 ? 'No tiene permiso para ver las compras de la página.' : textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  const query = $derived(aQuery(filtro))
  $effect(() => void cargar(query))
  const recargar = () => void cargar(aQuery(filtro))

  $effect(() => {
    fetchOpcionesPagina().then((o) => (opciones = o)).catch(() => {})
  })

  /** Reemplaza la compra con la que devolvió la acción (sin volver a pedir la página). */
  function refrescar(c: CompraWeb | null) {
    if (!c || !datos) return recargar()
    datos = { ...datos, items: datos.items.map((x) => (x.id === c.id ? c : x)) }
    if (dialogo?.compra.id === c.id) dialogo = { ...dialogo, compra: c }
  }

  function elegir(accion: AccionCompra, c: CompraWeb, boletos?: number[]) {
    if (accion === 'boleto') return void window.open(boletoPdf(c.token), '_blank', 'noopener')
    if (accion === 'reasignar') return boletos?.length ? void goto(`/venta?reasignar=${boletos.join(',')}`) : undefined
    dialogo = { tipo: accion, compra: c }
  }

  async function crearFactura() {
    if (!dialogo) return
    facturando = true
    try {
      const r = await reemitirFactura(dialogo.compra.id)
      r.resultado.filter((x) => x.error).forEach((f) => avisos.error(`Venta ${f.venta}: ${f.error}`))
      const hechas = r.resultado.filter((x) => x.factura)
      if (hechas.length) avisos.exito(hechas.map((x) => `Factura ${x.factura!.serie ?? ''}, DTE ${x.factura!.numero ?? ''}`).join('. '))
      refrescar(r.compra)
      dialogo = null
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      facturando = false
    }
  }

  function alternarTodas() {
    elegidas = todasElegidas ? [] : visibles.map((c) => c.id)
  }
</script>

<div class="flex flex-col gap-5">
  <section class="flex flex-col gap-3">
    <div class="grid grid-cols-2 gap-3 @3xl:grid-cols-[10rem_10rem_minmax(0,1fr)_auto] @3xl:items-end">
      <Campo etiqueta="Compradas desde" para="cw-desde">
        <input id="cw-desde" type="date" class={control} max={hoy} value={filtro.creadoDesde ?? ''} onchange={(e) => (filtro.creadoDesde = e.currentTarget.value || null)} />
      </Campo>
      <Campo etiqueta="Hasta" para="cw-hasta">
        <input id="cw-hasta" type="date" class={control} max={hoy} min={filtro.creadoDesde ?? undefined} value={filtro.creadoHasta ?? ''} onchange={(e) => (filtro.creadoHasta = e.currentTarget.value || null)} />
      </Campo>
      <label class="relative col-span-2 @3xl:col-span-1">
        <span class="sr-only">Buscar compras</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" class="{control} pl-9" placeholder="Comprador, correo, NIT, últimos 4, autorización o n.º de venta" autocomplete="off" bind:value={texto} />
      </label>
      <Boton icono="filter-alt-outline" class="col-span-2 @3xl:col-span-1" onclick={() => (masFiltros = true)}>
        Más filtros{#if activos}<span class="ml-1 rounded-full bg-tinta px-1.5 text-xs text-papel tabular-nums">{activos}</span>{/if}
      </Boton>
    </div>
    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Estado del pago">
      {#each ESTADOS as e (e.valor)}
        {@const activo = filtro.estados.includes(e.valor)}
        <button type="button" aria-pressed={activo} onclick={() => alternarEstado(e.valor)}
          class="inline-flex h-8 items-center rounded-full border px-3 text-sm transition-colors {activo ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 bg-papel text-tinta hover:bg-realce'}">{e.etiqueta}</button>
      {/each}
      {#if modificado}<Boton variante="quieto" tam="sm" onclick={limpiar}>Limpiar filtros</Boton>{/if}
    </div>
  </section>

  {#if datos}
    <dl class="grid grid-cols-2 overflow-hidden rounded-lg border border-linea bg-papel @2xl:grid-cols-3 @5xl:grid-cols-6">
      {#each kpis as k (k.etiqueta)}
        <div class="border-b border-linea p-3 odd:border-r @2xl:border-r @2xl:odd:border-r @5xl:border-b-0 @5xl:last:border-r-0">
          <dt class="text-xs text-tinta-3">{k.etiqueta}</dt>
          <dd class="mt-0.5 text-lg font-semibold tabular-nums">{k.valor}</dd>
          {#if k.nota}<dd class="text-xs text-tinta-3">{k.nota}</dd>{/if}
        </div>
      {/each}
    </dl>
    {#if datos.resumen.porEmpresa.length > 1 || datos.resumen.porEstado.length > 1}
      <div class="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
        {#if datos.resumen.porEmpresa.length > 1}
          <section class="rounded-lg border border-linea bg-papel p-3">
            <h3 class="mb-2 text-sm font-semibold">Cobrado por empresa (comercio)</h3>
            <ul class="flex flex-col gap-1 text-sm">
              {#each datos.resumen.porEmpresa as r (r.empresa)}
                <li class="flex justify-between gap-2"><span>{r.empresa} <span class="text-tinta-3 tabular-nums">({r.compras})</span></span><span class="tabular-nums">{r.monto.texto}</span></li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if datos.resumen.porEstado.length > 1}
          <section class="rounded-lg border border-linea bg-papel p-3">
            <h3 class="mb-2 text-sm font-semibold">Por estado del pago</h3>
            <ul class="flex flex-col gap-1.5 text-sm">
              {#each datos.resumen.porEstado as r (r.estado)}
                <li class="flex items-center justify-between gap-2">
                  <span class="flex items-center gap-2"><Pastilla etiqueta={ESTADOS_COMPRA[r.estado].etiqueta} severidad={SEVERIDAD_COMPRA[r.estado]} /><span class="text-tinta-3 tabular-nums">{r.compras}</span></span>
                  <span class="tabular-nums">{r.monto.texto}</span>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    {/if}
  {/if}

  {#if elegidas.length}
    <div class="sticky bottom-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-asfalto px-4 py-2.5 text-sm text-papel shadow-lg">
      <span>Selección: {suma.compras} {suma.compras === 1 ? 'compra' : 'compras'}, {suma.asientos} {suma.asientos === 1 ? 'asiento' : 'asientos'}, <strong class="tabular-nums">{quetzales(suma.centavos)}</strong></span>
      <button type="button" class="ml-auto text-papel/80 underline underline-offset-2 hover:text-papel" onclick={() => (elegidas = [])}>Quitar la selección</button>
    </div>
  {/if}

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !datos}
    <div class="h-48 animate-pulse rounded-lg bg-realce"></div>
  {:else if !visibles.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No hay compras con estos filtros.</p>
  {:else}
    <div class="flex flex-wrap items-center justify-between gap-3 text-sm">
      <label class="inline-flex items-center gap-2 text-tinta-2">
        <input type="checkbox" class="size-4 accent-jade" checked={todasElegidas} onchange={alternarTodas} />
        <span class="tabular-nums">{datos.total} {datos.total === 1 ? 'compra' : 'compras'}</span>
      </label>
      <div class="flex items-center gap-2">
        <Segmentado etiqueta="Ordenar por" opciones={ORDENES} valor={filtro.orden} onelegir={(id) => (filtro.orden = id as FiltroCompras['orden'])} />
        <Boton variante="quieto" tam="sm" icono={filtro.direccion === 'desc' ? 'arrow-downward' : 'arrow-upward'} aria-label={filtro.direccion === 'desc' ? 'De mayor a menor' : 'De menor a mayor'} title={filtro.direccion === 'desc' ? 'De mayor a menor' : 'De menor a mayor'}
          onclick={() => (filtro.direccion = filtro.direccion === 'desc' ? 'asc' : 'desc')} />
      </div>
    </div>

    <ul class="flex flex-col overflow-hidden rounded-lg border border-linea bg-papel {cargando ? 'opacity-60' : ''}">
      {#each visibles as c (c.id)}
        {@const est = estadoCompra(c)}
        {@const enviado = correoEnviado(c)}
        <li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-linea px-3 py-3 last:border-b-0
          @4xl:grid-cols-[auto_6.5rem_minmax(0,1.3fr)_minmax(0,1fr)_7rem_8.5rem_auto] @4xl:items-center {elegidas.includes(c.id) ? 'bg-jade-suave/50' : ''}">
          <input type="checkbox" class="mt-1 size-4 accent-jade @4xl:mt-0" aria-label="Elegir la compra {c.id}" bind:group={elegidas} value={c.id} />

          <button type="button" class="min-w-0 text-left @4xl:contents" onclick={() => (dialogo = { tipo: 'ver', compra: c })}>
            <span class="block text-xs text-tinta-3 tabular-nums @4xl:text-sm @4xl:text-tinta-2">{fechaCorta(c.creado)}</span>
            <span class="mt-1 block min-w-0 @4xl:mt-0"><ViajesCompra compra={c} /></span>
            <span class="mt-2 block min-w-0 @4xl:mt-0">
              <span class="block truncate font-medium">{c.comprador.nombre || '—'}</span>
              <span class="block truncate text-xs text-tinta-3">{c.comprador.email ?? ''}{c.comprador.email ? ', ' : ''}NIT {c.comprador.nit}</span>
            </span>
          </button>

          <div class="flex flex-col items-end gap-1 text-right @4xl:col-start-6 @4xl:row-start-1">
            <span class="font-semibold tabular-nums">{c.monto.texto}</span>
            {#if Number(c.recargoPorciento) > 0}<span class="text-xs text-tinta-3">incluye {Number(c.recargoPorciento)} %</span>{/if}
          </div>

          <div class="col-start-2 col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tinta-2 @4xl:col-span-1 @4xl:col-start-5 @4xl:row-start-1 @4xl:flex-col @4xl:items-start">
            <Pastilla etiqueta={ESTADOS_COMPRA[est].etiqueta} severidad={SEVERIDAD_COMPRA[est]} />
            <span class="inline-flex items-center gap-1" title={enviado ? `Enviado el ${fechaHora(enviado)}` : 'El boleto no se ha enviado por correo'}>
              <Icono nombre={enviado ? 'mark-email-read-outline' : 'unsubscribe-outline'} tam={16} class={enviado ? 'text-jade' : 'text-tinta-3'} />{enviado ? 'Correo enviado' : 'Sin correo'}
            </span>
            {#if c.empresa}<span class="@4xl:hidden">{c.empresa.nombre}</span>{/if}
          </div>

          <div class="row-start-1 col-start-3 -mt-1 -mr-1 @4xl:col-start-7 @4xl:m-0">
            <MenuCompra compra={c} onelegir={(a, b) => elegir(a, c, b)} />
          </div>
        </li>
      {/each}
    </ul>

    <div class="flex flex-wrap items-center justify-end gap-3 text-sm text-tinta-2">
      <label class="inline-flex items-center gap-2">
        Por página
        <select class="{estiloSeleccion} h-8 w-20" bind:value={filtro.porPagina}>
          {#each [25, 50, 100] as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </label>
      {#if paginas > 1}
        <Boton variante="quieto" tam="sm" icono="chevron-left" aria-label="Página anterior" disabled={filtro.pagina <= 1 || cargando} onclick={() => (filtro.pagina -= 1)} />
        <span class="tabular-nums">Página {datos.pagina} de {paginas}</span>
        <Boton variante="quieto" tam="sm" icono="chevron-right" aria-label="Página siguiente" disabled={filtro.pagina >= paginas || cargando} onclick={() => (filtro.pagina += 1)} />
      {/if}
    </div>
  {/if}
</div>

{#if masFiltros}
  <Dialogo titulo="Más filtros" ancho="md" bind:abierto={() => true, (x) => !x && (masFiltros = false)}>
    <div class="grid grid-cols-2 gap-4">
      <Campo etiqueta="Salida desde" para="cw-sdesde">
        <input id="cw-sdesde" type="date" class={control} value={filtro.salidaDesde ?? ''} onchange={(e) => (filtro.salidaDesde = e.currentTarget.value || null)} />
      </Campo>
      <Campo etiqueta="Salida hasta" para="cw-shasta">
        <input id="cw-shasta" type="date" class={control} min={filtro.salidaDesde ?? undefined} value={filtro.salidaHasta ?? ''} onchange={(e) => (filtro.salidaHasta = e.currentTarget.value || null)} />
      </Campo>
      <Campo etiqueta="Empresa del viaje" para="cw-empresa" class="col-span-2">
        <select id="cw-empresa" class={estiloSeleccion} value={filtro.empresa ?? ''} onchange={(e) => (filtro.empresa = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
          <option value="">Todas</option>
          {#each opciones.empresas as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
        </select>
      </Campo>
      <Campo etiqueta="Origen" para="cw-origen">
        <EstacionSelect id="cw-origen" valor={filtro.origen} estaciones={opciones.estaciones} propio={opciones.departamento} vacio="Cualquiera" oncambio={(id) => (filtro.origen = id)} />
      </Campo>
      <Campo etiqueta="Destino" para="cw-destino">
        <EstacionSelect id="cw-destino" valor={filtro.destino} estaciones={opciones.estaciones} propio={opciones.departamento} vacio="Cualquiera" oncambio={(id) => (filtro.destino = id)} />
      </Campo>
      <div class="col-span-2 flex flex-col gap-1.5">
        <span class="text-sm font-medium">Ida y vuelta</span>
        <Segmentado etiqueta="Ida y vuelta" opciones={[{ id: 'todos', nombre: 'Todas' }, { id: 'si', nombre: 'Ida y vuelta' }, { id: 'no', nombre: 'Solo ida' }]} valor={filtro.idaVuelta} onelegir={(id) => (filtro.idaVuelta = id as FiltroCompras['idaVuelta'])} />
      </div>
      <Campo etiqueta="Factura" para="cw-factura">
        <select id="cw-factura" class={estiloSeleccion} value={filtro.facturacion ?? ''} onchange={(e) => (filtro.facturacion = (e.currentTarget.value || null) as FiltroCompras['facturacion'])}>
          <option value="">Cualquiera</option><option value="certificada">Certificada</option><option value="pendiente">Pendiente</option><option value="no_aplica">No aplica</option>
        </select>
      </Campo>
      <Campo etiqueta="Tarjeta" para="cw-marca">
        <select id="cw-marca" class={estiloSeleccion} value={filtro.marca ?? ''} onchange={(e) => (filtro.marca = (e.currentTarget.value || null) as FiltroCompras['marca'])}>
          <option value="">Cualquiera</option><option value="visa">Visa</option><option value="mastercard">Mastercard</option>
        </select>
      </Campo>
      <Campo etiqueta="Monto mínimo (Q)" para="cw-min">
        <input id="cw-min" type="number" min="0" step="0.01" inputmode="decimal" class="{control} tabular-nums" bind:value={filtro.montoMinimo} />
      </Campo>
      <Campo etiqueta="Monto máximo (Q)" para="cw-max">
        <input id="cw-max" type="number" min="0" step="0.01" inputmode="decimal" class="{control} tabular-nums" bind:value={filtro.montoMaximo} />
      </Campo>
    </div>
    {#snippet pie()}
      <Boton variante="quieto" onclick={limpiarAvanzados}>Limpiar</Boton>
      <Boton variante="principal" onclick={() => (masFiltros = false)}>Ver resultados</Boton>
    {/snippet}
  </Dialogo>
{/if}

{#if dialogo?.tipo === 'ver'}
  <DetalleCompra compra={dialogo.compra} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'editar'}
  <EditarCompra compra={dialogo.compra} oncerrar={() => (dialogo = null)} onlisto={refrescar} />
{:else if dialogo?.tipo === 'posponer'}
  <PosponerCompra compra={dialogo.compra} oncerrar={() => (dialogo = null)} onlisto={refrescar} />
{:else if dialogo?.tipo === 'reenviar'}
  <ReenviarBoleto compra={dialogo.compra} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'anular'}
  <AnularDialogo ids={boletosParaAnular(dialogo.compra)} onlisto={recargar} oncerrar={() => (dialogo = null)} />
{:else if dialogo?.tipo === 'factura'}
  {@const c = dialogo.compra}
  {@const certificadas = c.ventas.filter((v) => v.factura && !v.factura.anulada).length}
  <Confirmar titulo="Crear factura" accion="Crear factura" ocupado={facturando} onaceptar={crearFactura} oncerrar={() => (dialogo = null)}>
    <p>
      {certificadas ? `Se anulará en el certificador la factura vigente${certificadas > 1 ? ' de cada viaje' : ''} y se` : 'Se'} registrará una nueva con los datos actuales del comprador
      ({c.comprador.nombreFactura || c.comprador.nombre || '—'}, NIT {c.comprador.nit}). El boleto en PDF se genera con la factura nueva y no se envía al cliente.
    </p>
  </Confirmar>
{/if}
