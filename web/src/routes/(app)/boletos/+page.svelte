<script lang="ts">
  /**
   * Boletos: buscar los vendidos y operar sobre ellos. Arriba, los filtros
   * (se aplican al cambiar; el id y el asiento, al dejar de escribir). Al
   * centro, la lista paginada en el servidor: una tabla en pantallas anchas
   * y talones en las angostas, con el canal de venta en el borde. Un clic
   * elige un boleto; con «Varios», se marcan casillas que se conservan al
   * cambiar de página o de filtros. Abajo, fija, la barra de lo elegido con
   * sus acciones: cada una dice por qué no se puede y, con varios, se aplica
   * a los que la admiten. `?id=` abre ese boleto; `?salida=` filtra por salida.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { DropdownMenu } from 'bits-ui'
  import { onDestroy, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import AnularDialogo from '#lib/boleto/AnularDialogo.svelte'
  import CancelarDialogo from '#lib/boleto/CancelarDialogo.svelte'
  import ChequearDialogo from '#lib/boleto/ChequearDialogo.svelte'
  import ConsultarDialogo from '#lib/boleto/ConsultarDialogo.svelte'
  import CorreoDialogo from '#lib/boleto/CorreoDialogo.svelte'
  import EstadoBoleto from '#lib/boleto/EstadoBoleto.svelte'
  import LoteDialogo from '#lib/boleto/LoteDialogo.svelte'
  import NavegadorCola from '#lib/boleto/NavegadorCola.svelte'
  import RevertirDialogo from '#lib/boleto/RevertirDialogo.svelte'
  import { fetchBoletosListado, fetchOpcionesBoletos } from '#lib/boleto/api.ts'
  import { descargarBoletoPdf } from '#lib/boleto/pdf.ts'
  import { reimprimirBoletos } from '#lib/boleto/reimprimir.ts'
  import { CANALES, ESTADOS, aQuery, alternarOrden, disponibilidadVarios, documentoTexto, filtroInicial, filtrosActivos, paginaInicial, type AccionBoleto, type FiltroBoletos, type Pagina } from '#lib/dominio/boleto/listado.ts'
  import type { AccionLote } from '#lib/dominio/boleto/lote.ts'
  import type { BoletoFila, CanalVenta, EstadoBoleto as Estado, OpcionesBoletos, OrdenBoletos, PaginaBoletos } from '#lib/dominio/boleto/types.ts'
  import { fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion as selectClase } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'

  // —— Acciones del panel ——
  interface Accion {
    accion: AccionBoleto
    etiqueta: string
    icono: string
    ayuda: string
    peligro?: boolean
  }
  const ACCIONES: Accion[][] = [
    [
      { accion: 'consultar', etiqueta: 'Consultar', icono: 'visibility-outline', ayuda: 'Ver todos los datos del boleto' },
      { accion: 'factura', etiqueta: 'Reimprimir', icono: 'print-outline', ayuda: 'Reimprimir el ticket con la factura' },
      { accion: 'pdf', etiqueta: 'PDF', icono: 'picture-as-pdf-outline', ayuda: 'Descargar el boleto en PDF' },
      { accion: 'bitacora', etiqueta: 'Bitácora', icono: 'history', ayuda: 'Quién hizo qué con el boleto' },
    ],
    [
      { accion: 'correo', etiqueta: 'Correo', icono: 'mail-outline', ayuda: 'Enviar el boleto por correo' },
      { accion: 'chequear', etiqueta: 'Chequear', icono: 'how-to-reg-outline', ayuda: 'El pasajero se presentó a abordar' },
    ],
    [
      { accion: 'reasignar', etiqueta: 'Reasignar', icono: 'swap-horiz', ayuda: 'Cambiar de asiento o de salida' },
      { accion: 'cancelar', etiqueta: 'No viaja', icono: 'person-off-outline', ayuda: 'Libera el asiento; la venta y la factura se conservan' },
      { accion: 'revertir', etiqueta: 'Sí viaja', icono: 'undo', ayuda: 'El cancelado vuelve a emitido si su asiento sigue libre' },
      { accion: 'anular', etiqueta: 'Anular', icono: 'cancel-outline', ayuda: 'Anula el boleto y su factura', peligro: true },
    ],
  ]

  // —— Columnas (las opcionales se recuerdan por usuario) ——
  interface Columna {
    clave: string
    titulo: string
    orden?: OrdenBoletos
    derecha?: boolean
  }
  const OPCIONALES: Columna[] = [
    { clave: 'creada', titulo: 'Creado', orden: 'creada' },
    { clave: 'clienteDocumento', titulo: 'Facturado a', orden: 'clienteDocumento' },
    { clave: 'tipoPago', titulo: 'Tipo de pago' },
    { clave: 'referenciaExterna', titulo: 'Ref. externa' },
    { clave: 'autorizacion', titulo: 'Autorización de tarjeta' },
    { clave: 'reasignadoDe', titulo: 'Reasignado de', derecha: true },
    { clave: 'empresa', titulo: 'Empresa' },
  ]
  const claveColumnas = () => `fdn:boletos.columnas:${sesion.user ?? ''}`
  function leerColumnas(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(claveColumnas()) ?? '[]')
      return Array.isArray(v) ? v.filter((k) => OPCIONALES.some((c) => c.clave === k)) : []
    } catch {
      return []
    }
  }
  let extras = $state<string[]>(leerColumnas())
  function alternarColumna(clave: string) {
    extras = extras.includes(clave) ? extras.filter((k) => k !== clave) : OPCIONALES.map((c) => c.clave).filter((k) => k === clave || extras.includes(k))
    try {
      localStorage.setItem(claveColumnas(), JSON.stringify(extras))
    } catch {
      // Sin almacenamiento: dura la visita.
    }
  }
  const columnasExtra = $derived(OPCIONALES.filter((c) => extras.includes(c.clave)))

  /** Empresas en este orden; las demás, al final. */
  const EMPRESAS_ORDEN = ['PIONERA', 'MAYA DE ORO', 'ROSITA', 'STARBUS-TRPACIF', 'CORP PIONERA', 'MITOCHA']
  const LIBERADOS: Estado[] = ['anulado', 'reasignado', 'cancelado', 'pospuesto']

  // —— Estado ——
  let opciones = $state<OpcionesBoletos | null>(null)
  let datos = $state<PaginaBoletos | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let filtro = $state<FiltroBoletos>(filtroInicial())
  let aplicado = $state<FiltroBoletos>(filtroInicial())
  let pagina = $state<Pagina>(paginaInicial())
  let masFiltros = $state(false)
  let elegido = $state<BoletoFila | null>(null)
  let varios = $state(false)
  let marcados = $state<Map<number, BoletoFila>>(new Map())
  let ocupado = $state<AccionBoleto | null>(null)

  type Dialogo =
    | { tipo: 'consultar'; ids: number[]; i: number }
    | { tipo: 'bitacora'; ids: number[]; i: number }
    | { tipo: 'cancelar' | 'revertir' | 'chequear' | 'correo'; boleto: BoletoFila }
    | { tipo: 'lote'; accion: AccionLote; boletos: BoletoFila[] }
    | { tipo: 'anular'; ids: number[] }
  let dialogo = $state<Dialogo | null>(null)
  /** La bitácora se abre también desde Consultar, encima. */
  let bitacoraDe = $state<number | null>(null)

  const puede = $derived(opciones?.puede ?? { cancelar: false, anular: false, reasignar: false, chequear: false })
  const objetivo = $derived<BoletoFila[]>(varios ? [...marcados.values()] : elegido ? [elegido] : [])
  const estadoAcciones = $derived(disponibilidadVarios(objetivo, puede))
  const activos = $derived(filtrosActivos(filtro) + (filtro.fecha ? 1 : 0))
  const enMasFiltros = $derived([filtro.origen, filtro.destino, filtro.clase].filter((v) => v !== null).length + (filtro.estados.length ? 1 : 0) + (filtro.canales.length ? 1 : 0) + (filtro.empresas.length ? 1 : 0))
  const empresas = $derived.by(() => {
    const rango = (n: string) => {
      const i = EMPRESAS_ORDEN.indexOf(n.toUpperCase())
      return i === -1 ? EMPRESAS_ORDEN.length : i
    }
    return [...(opciones?.empresas ?? [])].sort((a, b) => rango(a.nombre) - rango(b.nombre))
  })

  // —— Filtros ——
  let espera: ReturnType<typeof setTimeout> | undefined
  /** Pasa el filtro a aplicado (si cambió algo) y vuelve a la primera página. */
  function aplicar() {
    clearTimeout(espera)
    const nuevo = $state.snapshot(filtro)
    if (JSON.stringify(nuevo) === JSON.stringify($state.snapshot(aplicado))) return
    aplicado = nuevo
    pagina = { ...pagina, pagina: 1 }
  }
  /** El id y el asiento: al dejar de escribir. */
  function aplicarLuego() {
    clearTimeout(espera)
    espera = setTimeout(aplicar, 450)
  }
  onDestroy(() => clearTimeout(espera))

  const numero = (t: string) => {
    const d = t.replace(/\D/g, '')
    return d ? Number(d) : null
  }
  function alternar<T>(lista: T[], v: T, orden?: readonly T[]): T[] {
    const r = lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]
    return orden ? orden.filter((x) => r.includes(x)) : r
  }
  function limpiar() {
    filtro = filtroInicial()
    aplicar()
  }

  // —— Datos ——
  const consulta = $derived(aQuery(aplicado, pagina))
  let pedido = 0
  async function cargar() {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const r = await fetchBoletosListado(consulta)
      if (n !== pedido) return
      datos = r
      // El elegido y los marcados que vienen en la página se refrescan con sus datos nuevos.
      if (elegido) elegido = r.items.find((b) => b.id === elegido!.id) ?? null
      if (r.items.some((b) => marcados.has(b.id))) marcados = new Map([...marcados].map(([id, b]) => [id, r.items.find((x) => x.id === id) ?? b]))
    } catch (e) {
      if (n === pedido) error = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver los boletos.' : textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void consulta
    untrack(cargar)
  })
  $effect(() => {
    fetchOpcionesBoletos().then(
      (o) => (opciones = o),
      () => (opciones = null),
    )
  })

  // `?id=` abre ese boleto (enlaces de otras pantallas); `?salida=` filtra por salida.
  $effect(() => {
    const q = new URLSearchParams(page.url.search)
    untrack(() => {
      const id = Number(q.get('id'))
      const salida = Number(q.get('salida'))
      if (Number.isInteger(id) && id > 0) {
        filtro = { ...filtroInicial(), id }
        aplicar()
        dialogo = { tipo: 'consultar', ids: [id], i: 0 }
      } else if (Number.isInteger(salida) && salida > 0) {
        filtro = { ...filtroInicial(), salida }
        aplicar()
      }
    })
  })

  // —— Selección ——
  function elegir(b: BoletoFila) {
    if (varios) marcar(b, !marcados.has(b.id))
    else elegido = elegido?.id === b.id ? null : b
  }
  function marcar(b: BoletoFila, si: boolean) {
    const m = new Map(marcados)
    if (si) m.set(b.id, b)
    else m.delete(b.id)
    marcados = m
  }
  const paginaMarcada = $derived(!!datos?.items.length && datos.items.every((b) => marcados.has(b.id)))
  function marcarPagina(si: boolean) {
    const m = new Map(marcados)
    for (const b of datos?.items ?? []) si ? m.set(b.id, b) : m.delete(b.id)
    marcados = m
  }
  /** Al entrar, el elegido queda marcado; al salir, si quedó uno solo, ese es el elegido. */
  function alternarVarios() {
    if (varios) {
      elegido = marcados.size === 1 ? [...marcados.values()][0]! : null
      marcados = new Map()
    } else {
      marcados = new Map(elegido ? [[elegido.id, elegido]] : [])
      elegido = null
    }
    varios = !varios
  }
  function soltar() {
    elegido = null
    marcados = new Map()
  }
  function teclaFila(e: KeyboardEvent, b: BoletoFila) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      elegir(b)
    }
  }

  /** Tras operar: la lista otra vez y los marcados de otras páginas, cada uno por su id. */
  async function alTerminar() {
    await cargar()
    const fuera = [...marcados.keys()].filter((id) => !datos?.items.some((b) => b.id === id))
    if (!fuera.length) return
    const filas = await Promise.all(fuera.map((id) => fetchBoletosListado(aQuery({ ...filtroInicial(), id }, paginaInicial())).then((r) => r.items.find((b) => b.id === id) ?? null, () => null)))
    marcados = new Map([...marcados].map(([id, b]) => [id, filas.find((x) => x?.id === id) ?? b]))
  }

  async function ejecutar(accion: AccionBoleto) {
    const estado = estadoAcciones[accion]
    if (!estado.habilitada) return
    const boletos = objetivo.filter((b) => estado.admiten.includes(b.id))
    const ids = boletos.map((b) => b.id)
    if (!ids.length) return
    const omitidos = objetivo.length - ids.length
    if (omitidos) avisos.info(omitidos === 1 ? 'Un boleto no lo admite y se deja fuera.' : `${omitidos} boletos no lo admiten y se dejan fuera.`)
    switch (accion) {
      case 'consultar':
      case 'bitacora':
        dialogo = { tipo: accion, ids, i: 0 }
        break
      case 'reasignar':
        await goto(enlace('venta', {}, { reasignar: ids.join(',') }) ?? '/venta')
        break
      case 'factura':
        ocupado = 'factura'
        try {
          await reimprimirBoletos(ids)
        } catch (e) {
          avisos.error(textoDeError(e) || 'No se pudo reimprimir.')
        } finally {
          ocupado = null
        }
        break
      case 'pdf':
        ocupado = 'pdf'
        for (const id of ids) await descargarBoletoPdf(id)
        ocupado = null
        break
      case 'anular':
        dialogo = { tipo: 'anular', ids }
        break
      case 'chat':
        break
      default:
        dialogo = boletos.length > 1 ? { tipo: 'lote', accion, boletos } : { tipo: accion, boleto: boletos[0]! }
    }
  }
  function cerrarDialogo() {
    if (dialogo?.tipo === 'consultar' && page.url.searchParams.has('id')) void goto('/boletos', { replace: true, shallow: true })
    dialogo = null
  }

  // —— Orden y páginas ——
  function ordenar(orden: OrdenBoletos) {
    pagina = alternarOrden(pagina, orden)
  }
  const totalPaginas = $derived(datos ? Math.max(1, Math.ceil(datos.total / pagina.porPagina)) : 1)
  const irA = (n: number) => (pagina = { ...pagina, pagina: Math.min(totalPaginas, Math.max(1, n)) })

  // —— Textos ——
  const cuando = (iso: string | null) => (iso ? `${fecha(iso)} ${hora(iso)}` : '—')
  const dia = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  const CANAL_BORDE: Record<CanalVenta, string> = { estacion: 'border-l-canal-estacion', agencia: 'border-l-canal-agencia', web: 'border-l-canal-web' }
  const CANAL_TEXTO: Record<CanalVenta, string> = { estacion: 'Estación', agencia: 'Agencia', web: 'Página web' }
  function extra(b: BoletoFila, clave: string): string {
    switch (clave) {
      case 'creada':
        return cuando(b.creada)
      case 'clienteDocumento':
        return b.clienteDocumento ? `${b.clienteDocumento.nombre}${b.clienteDocumento.documento ? ` (${b.clienteDocumento.documento})` : ''}` : '—'
      default: {
        const v = (b as unknown as Record<string, unknown>)[clave]
        return v === null || v === undefined || v === '' ? '—' : String(v)
      }
    }
  }
  const vendio = (b: BoletoFila) => [b.estacionAlias ?? b.estacion, b.username ?? b.usuario].filter(Boolean).join(' · ') || '—'
  const resumenSeleccion = $derived(
    objetivo.length === 1 ? `Boleto ${objetivo[0]!.id}, asiento ${objetivo[0]!.asiento}` : `${objetivo.length} boletos marcados`,
  )
  const chip = (activa: boolean) => `h-8 rounded-full border px-3 text-sm transition-colors ${activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}`
</script>

<svelte:head><title>Boletos · Fuentes del Norte</title></svelte:head>

{#snippet encabezado(titulo: string, orden?: OrdenBoletos, derecha = false)}
  <th scope="col" class="px-3 py-2.5 font-medium whitespace-nowrap {derecha ? 'text-right' : 'text-left'}" aria-sort={orden && pagina.orden === orden ? (pagina.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
    {#if orden}
      <button type="button" class="inline-flex items-center gap-1 rounded hover:text-tinta {pagina.orden === orden ? 'text-tinta' : ''}" onclick={() => ordenar(orden)}>
        {titulo}
        <Icono nombre={pagina.orden === orden ? (pagina.dir === 'asc' ? 'arrow-upward' : 'arrow-downward') : 'unfold-more'} tam={15} class={pagina.orden === orden ? '' : 'opacity-40'} />
      </button>
    {:else}{titulo}{/if}
  </th>
{/snippet}

{#snippet casilla(b: BoletoFila)}
  <span class="grid size-5 place-items-center rounded border-2 {marcados.has(b.id) ? 'border-jade bg-jade text-sobre-jade' : 'border-linea-2 bg-papel'}" aria-hidden="true">
    {#if marcados.has(b.id)}<Icono nombre="check" tam={15} />{/if}
  </span>
{/snippet}

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Boletos</h1>
      <p class="text-sm text-tinta-2" aria-live="polite">
        {#if datos}
          {datos.totalExacto === false ? 'Más de ' : ''}{datos.total.toLocaleString('es-GT')} {datos.total === 1 ? 'boleto' : 'boletos'}{#if !aplicado.fecha && !aplicado.id}, de salidas y ventas entre el {dia(datos.desde)} y el {dia(datos.hasta)}{/if}
        {:else if cargando}Buscando…{/if}
      </p>
    </div>
    {#if activos}<Boton variante="quieto" tam="sm" icono="filter-alt-off-outline" onclick={limpiar}>Quitar los filtros</Boton>{/if}
  </header>

  <!-- Filtros -->
  <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3 @3xl:p-4" aria-label="Filtros">
    <div class="flex flex-wrap items-end gap-3">
      <label class="flex w-28 flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Boleto</span>
        <input class={control} inputmode="numeric" placeholder="Id" value={filtro.id ?? ''} oninput={(e) => ((filtro.id = numero(e.currentTarget.value)), aplicarLuego())} />
      </label>
      <label class="flex w-24 flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Asiento</span>
        <input class={control} inputmode="numeric" placeholder="N.º" value={filtro.asiento ?? ''} oninput={(e) => ((filtro.asiento = numero(e.currentTarget.value)), aplicarLuego())} />
      </label>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2" id="dia-salida">Día de la salida</span>
        <div class="flex gap-2" role="group" aria-labelledby="dia-salida">
          <div class="relative">
            <input type="date" class="{control} w-44 {filtro.fecha ? '' : 'text-tinta-3'}" value={filtro.fecha ?? ''} aria-label="Día de la salida" onchange={(e) => ((filtro.fecha = e.currentTarget.value || null), filtro.fecha || (filtro.hora = null), aplicar())} />
          </div>
          {#if filtro.fecha}
            <input type="time" step="300" class="{control} w-32" value={filtro.hora ?? ''} aria-label="Hora de la salida" onchange={(e) => ((filtro.hora = e.currentTarget.value || null), aplicar())} />
            <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cualquier día" title="Cualquier día" onclick={() => ((filtro.fecha = null), (filtro.hora = null), aplicar())}><Icono nombre="close" /></button>
          {/if}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 pb-1">
        <button type="button" class={chip(filtro.mios)} aria-pressed={filtro.mios} onclick={() => ((filtro.mios = !filtro.mios), aplicar())}>Los que vendí</button>
        <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm text-tinta-2 hover:bg-realce" aria-expanded={masFiltros} aria-controls="mas-filtros" onclick={() => (masFiltros = !masFiltros)}>
          <Icono nombre="tune" tam={17} />Más filtros{#if enMasFiltros}<span class="grid size-5 place-items-center rounded-full bg-jade text-xs font-semibold text-sobre-jade">{enMasFiltros}</span>{/if}
          <Icono nombre={masFiltros ? 'expand-less' : 'expand-more'} tam={17} />
        </button>
      </div>
      {#if filtro.salida}
        <span class="inline-flex h-8 items-center gap-1 self-end rounded-full bg-realce pr-1 pl-3 text-sm">
          Salida {filtro.salida}
          <button type="button" class="grid size-6 place-items-center rounded-full hover:bg-linea" aria-label="Quitar la salida" onclick={() => ((filtro.salida = null), aplicar())}><Icono nombre="close" tam={15} /></button>
        </span>
      {/if}
    </div>

    {#if masFiltros}
      <div id="mas-filtros" class="flex flex-col gap-4 border-t border-linea pt-3">
        <div class="flex flex-wrap items-end gap-3">
          <label class="flex min-w-44 flex-1 flex-col gap-1.5 @3xl:max-w-64">
            <span class="text-sm font-medium text-tinta-2">Sube en</span>
            <EstacionSelect valor={filtro.origen} estaciones={opciones?.estaciones ?? []} propio={acceso.estacionTrabajo?.departamento ?? null} oncambio={(id) => ((filtro.origen = id), aplicar())} />
          </label>
          <label class="flex min-w-44 flex-1 flex-col gap-1.5 @3xl:max-w-64">
            <span class="text-sm font-medium text-tinta-2">Baja en</span>
            <EstacionSelect valor={filtro.destino} estaciones={opciones?.estaciones ?? []} oncambio={(id) => ((filtro.destino = id), aplicar())} />
          </label>
          <div class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Clase</span>
            <div class="flex h-10 items-center gap-1.5">
              {#each ['A', 'B'] as const as c (c)}
                <button type="button" class={chip(filtro.clase === c)} aria-pressed={filtro.clase === c} onclick={() => ((filtro.clase = filtro.clase === c ? null : c), aplicar())}>{c}</button>
              {/each}
            </div>
          </div>
        </div>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-medium text-tinta-2">Estado</legend>
          <div class="flex flex-wrap gap-1.5">
            {#each ESTADOS as e (e.valor)}
              <button type="button" class={chip(filtro.estados.includes(e.valor))} aria-pressed={filtro.estados.includes(e.valor)} onclick={() => ((filtro.estados = alternar(filtro.estados, e.valor)), aplicar())}>{e.etiqueta}</button>
            {/each}
          </div>
        </fieldset>
        <div class="flex flex-wrap gap-x-8 gap-y-4">
          <fieldset>
            <legend class="mb-1.5 text-sm font-medium text-tinta-2">Vendido en</legend>
            <div class="flex flex-wrap gap-1.5">
              {#each CANALES as c (c.valor)}
                {@const activa = filtro.canales.includes(c.valor)}
                <button type="button" class="{chip(activa)} inline-flex items-center gap-2" aria-pressed={activa} onclick={() => ((filtro.canales = alternar(filtro.canales, c.valor, CANALES.map((x) => x.valor))), aplicar())}>
                  <span class="size-2.5 rounded-full {c.valor === 'estacion' ? 'bg-canal-estacion' : c.valor === 'agencia' ? 'bg-canal-agencia' : 'bg-canal-web'}"></span>{CANAL_TEXTO[c.valor]}
                </button>
              {/each}
            </div>
          </fieldset>
          {#if empresas.length > 1}
            <fieldset>
              <legend class="mb-1.5 text-sm font-medium text-tinta-2">Empresa</legend>
              <div class="flex flex-wrap gap-1.5">
                {#each empresas as e (e.id)}
                  <button type="button" class={chip(filtro.empresas.includes(e.id))} aria-pressed={filtro.empresas.includes(e.id)} onclick={() => ((filtro.empresas = alternar(filtro.empresas, e.id)), aplicar())}>{e.nombre}</button>
                {/each}
              </div>
            </fieldset>
          {/if}
        </div>
      </div>
    {/if}
  </section>

  <!-- Herramientas de la lista -->
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <button type="button" class="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium {varios ? 'border-jade bg-jade-suave text-jade' : 'border-linea-2 text-tinta-2 hover:bg-realce'}" aria-pressed={varios} onclick={alternarVarios}>
        <Icono nombre={varios ? 'check-box' : 'library-add-check-outline'} tam={18} />{varios ? 'Marcando varios' : 'Marcar varios'}
      </button>
      {#if varios && datos?.items.length}
        <button type="button" class="h-9 rounded-md px-3 text-sm text-tinta-2 hover:bg-realce" onclick={() => marcarPagina(!paginaMarcada)}>{paginaMarcada ? 'Desmarcar esta página' : 'Marcar esta página'}</button>
      {/if}
    </div>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger class="hidden h-9 items-center gap-1.5 rounded-md px-3 text-sm text-tinta-2 hover:bg-realce @5xl:inline-flex">
        <Icono nombre="view-column-outline" tam={18} />Columnas{#if extras.length}<span class="text-tinta-3">+{extras.length}</span>{/if}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} class="z-50 w-60 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
          <p class="px-3 pt-1.5 pb-2 text-sm text-tinta-3">Columnas que se suman a la tabla</p>
          {#each OPCIONALES as c (c.clave)}
            <DropdownMenu.CheckboxItem checked={extras.includes(c.clave)} closeOnSelect={false} onCheckedChange={() => alternarColumna(c.clave)} class="flex h-9 cursor-default items-center gap-2.5 rounded-md px-3 text-sm outline-none data-highlighted:bg-realce">
              {#snippet children({ checked })}
                <span class="grid size-4 place-items-center rounded border {checked ? 'border-jade bg-jade text-sobre-jade' : 'border-linea-2'}">{#if checked}<Icono nombre="check" tam={13} />{/if}</span>{c.titulo}
              {/snippet}
            </DropdownMenu.CheckboxItem>
          {/each}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

  <!-- La lista -->
  <div class="relative" aria-busy={cargando}>
    {#if cargando && datos}<div class="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-jade"></div>{/if}

    {#if datos && !datos.items.length}
      <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-center">
        <Icono nombre="confirmation-number-outline" tam={32} class="text-tinta-3" />
        <p class="font-medium">Ningún boleto coincide con estos filtros.</p>
        {#if activos}<Boton variante="quieto" tam="sm" onclick={limpiar}>Quitar los filtros</Boton>{/if}
      </div>
    {:else if !datos && cargando}
      <div class="flex flex-col gap-2">{#each { length: 6 } as _, i (i)}<div class="h-14 animate-pulse rounded-md bg-realce"></div>{/each}</div>
    {:else if datos}
      <!-- Pantalla ancha: tabla -->
      <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @5xl:block">
        <table class="w-full border-collapse text-sm">
          <thead class="border-b border-linea text-tinta-2">
            <tr>
              {#if varios}<th scope="col" class="w-10 px-3"><span class="sr-only">Marcado</span></th>{/if}
              {@render encabezado('Asiento', 'numero')}
              {@render encabezado('Boleto', 'id')}
              {@render encabezado('Salida', 'fecha')}
              {@render encabezado('Trayecto', 'ruta')}
              {@render encabezado('Pasajero', 'clienteBoleto')}
              {@render encabezado('Vendió')}
              {@render encabezado('Precio', undefined, true)}
              {@render encabezado('Documento')}
              {@render encabezado('Estado')}
              {#each columnasExtra as c (c.clave)}{@render encabezado(c.titulo, c.orden, c.derecha)}{/each}
            </tr>
          </thead>
          <tbody>
            {#each datos.items as b (b.id)}
              {@const sel = varios ? marcados.has(b.id) : elegido?.id === b.id}
              {@const liberado = LIBERADOS.includes(b.estado)}
              <tr
                tabindex="0"
                aria-selected={sel}
                class="cursor-pointer border-b border-l-4 border-b-linea last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jade {CANAL_BORDE[b.canal]} {sel ? 'bg-jade-suave' : 'hover:bg-realce/60'} {liberado ? 'text-tinta-3' : ''}"
                onclick={() => elegir(b)}
                onkeydown={(e) => teclaFila(e, b)}
              >
                {#if varios}<td class="px-3">{@render casilla(b)}</td>{/if}
                <td class="px-3 py-2"><span class="letrero text-xl leading-none font-bold {b.estado === 'anulado' ? 'line-through' : ''}">{b.asiento}</span>{#if b.clase === 'B'}<span class="ml-1 text-xs text-tinta-3">B</span>{/if}</td>
                <td class="px-3 py-2 tabular-nums">{b.id}</td>
                <td class="px-3 py-2 whitespace-nowrap tabular-nums">{cuando(b.fecha)}</td>
                <td class="max-w-64 px-3 py-2">
                  <div class="truncate font-medium" title="{b.sube ?? ''} → {b.baja ?? ''}">{b.subeAlias ?? b.sube ?? '—'} → {b.bajaAlias ?? b.baja ?? '—'}</div>
                  <div class="truncate text-xs text-tinta-3" title={b.rutaPuntas ?? b.ruta}>{b.rutaCorta ?? b.ruta}</div>
                </td>
                <td class="max-w-56 truncate px-3 py-2" title={b.clienteBoleto?.nombre}>{b.clienteBoleto?.nombre ?? '—'}</td>
                <td class="max-w-40 truncate px-3 py-2 text-tinta-2" title="{CANAL_TEXTO[b.canal]}{b.estacion ? `, ${b.estacion}` : ''}{b.usuario ? `, ${b.usuario}` : ''}">{vendio(b)}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap tabular-nums">{b.precio?.texto ?? '—'}{#if b.sinCobro}<span class="text-tinta-3" title="Sin cobro"> *</span>{/if}</td>
                <td class="max-w-44 truncate px-3 py-2 text-tinta-2" title={documentoTexto(b.documento)}>{documentoTexto(b.documento)}</td>
                <td class="px-3 py-2"><EstadoBoleto estado={b.estado} /></td>
                {#each columnasExtra as c (c.clave)}<td class="max-w-48 truncate px-3 py-2 text-tinta-2 {c.derecha ? 'text-right tabular-nums' : ''}">{extra(b, c.clave)}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pantalla angosta: talones -->
      <ul class="flex flex-col gap-2 @5xl:hidden">
        {#each datos.items as b (b.id)}
          {@const sel = varios ? marcados.has(b.id) : elegido?.id === b.id}
          <li>
            <button type="button" aria-pressed={sel} class="flex w-full items-stretch gap-3 rounded-md border border-l-4 p-3 text-left {CANAL_BORDE[b.canal]} {sel ? 'border-y-jade border-r-jade bg-jade-suave' : 'border-y-linea border-r-linea bg-papel'} {LIBERADOS.includes(b.estado) ? 'text-tinta-3' : ''}" onclick={() => elegir(b)}>
              {#if varios}<span class="self-center">{@render casilla(b)}</span>{/if}
              <span class="flex w-11 shrink-0 flex-col items-center justify-center border-r border-dashed border-linea-2 pr-3">
                <span class="letrero text-2xl leading-none font-bold {b.estado === 'anulado' ? 'line-through' : ''}">{b.asiento}</span>
                {#if b.clase === 'B'}<span class="text-xs text-tinta-3">B</span>{/if}
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{b.subeAlias ?? b.sube ?? '—'} → {b.bajaAlias ?? b.baja ?? '—'}</span>
                <span class="block truncate text-sm text-tinta-2">{cuando(b.fecha)}, boleto {b.id}</span>
                <span class="block truncate text-sm text-tinta-3">{b.clienteBoleto?.nombre ?? 'Sin pasajero'}</span>
              </span>
              <span class="flex shrink-0 flex-col items-end justify-between gap-1">
                <span class="tabular-nums">{b.precio?.texto ?? '—'}</span>
                <EstadoBoleto estado={b.estado} />
              </span>
            </button>
          </li>
        {/each}
      </ul>

      <!-- Páginas -->
      <nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Páginas">
        <label class="flex items-center gap-2 text-sm text-tinta-2">
          Por página
          <select class="{selectClase} h-9 w-20" value={pagina.porPagina} onchange={(e) => (pagina = { ...pagina, pagina: 1, porPagina: Number(e.currentTarget.value) })}>
            {#each opciones?.porPagina ?? [10, 15, 25, 50, 100] as n (n)}<option value={n}>{n}</option>{/each}
          </select>
        </label>
        <div class="flex items-center gap-1">
          <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina.pagina <= 1} aria-label="Página anterior" onclick={() => irA(pagina.pagina - 1)}><Icono nombre="chevron-left" /></button>
          <span class="min-w-28 text-center text-sm tabular-nums">Página {pagina.pagina} de {totalPaginas}{datos.totalExacto === false ? '+' : ''}</span>
          <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40" disabled={pagina.pagina >= totalPaginas && datos.totalExacto !== false} aria-label="Página siguiente" onclick={() => (pagina = { ...pagina, pagina: pagina.pagina + 1 })}><Icono nombre="chevron-right" /></button>
        </div>
      </nav>
    {/if}
  </div>
</div>

<!-- Lo elegido y sus acciones: fijo abajo, sobre la barra del teléfono -->
{#if objetivo.length}
  <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-linea bg-papel/95 backdrop-blur lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]" role="toolbar" aria-label="Acciones de lo elegido">
    <div class="@container mx-auto flex max-w-[100rem] items-center gap-3 px-4 py-2 lg:px-8">
      <div class="flex min-w-0 items-center gap-1">
        <span class="truncate font-medium">{resumenSeleccion}</span>
        <button type="button" class="grid size-8 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Soltar lo elegido" title="Soltar lo elegido" onclick={soltar}><Icono nombre="close" tam={18} /></button>
      </div>

      <!-- Ancho: botones agrupados -->
      <div class="ml-auto hidden items-center gap-1 @3xl:flex">
        {#each ACCIONES as grupo, gi (gi)}
          {#if gi > 0}<span class="mx-1 h-6 w-px bg-linea" aria-hidden="true"></span>{/if}
          {#each grupo as a (a.accion)}
            {@const e = estadoAcciones[a.accion]}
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

      <!-- Angosto: Consultar y el resto en un menú -->
      <div class="ml-auto flex items-center gap-1 @3xl:hidden">
        <Boton tam="sm" icono="visibility-outline" disabled={!estadoAcciones.consultar.habilitada} onclick={() => ejecutar('consultar')}>Consultar</Boton>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger class="inline-flex h-8 items-center gap-1 rounded-md bg-tinta px-3 text-sm font-medium text-papel">Acciones<Icono nombre="expand-less" tam={18} /></DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content side="top" align="end" sideOffset={8} class="z-50 max-h-[70dvh] w-72 overflow-y-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
              {#each ACCIONES as grupo, gi (gi)}
                {#if gi > 0}<DropdownMenu.Separator class="my-1 h-px bg-linea" />{/if}
                {#each grupo as a (a.accion)}
                  {@const e = estadoAcciones[a.accion]}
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

<!-- Diálogos -->
{#if dialogo?.tipo === 'consultar'}
  {@const d = dialogo}
  <ConsultarDialogo id={d.ids[d.i]!} onver={(id) => (dialogo = { tipo: 'consultar', ids: [id], i: 0 })} onbitacora={(id) => (bitacoraDe = id)} oncerrar={cerrarDialogo}>
    {#snippet navegador()}{#if d.ids.length > 1}<NavegadorCola posicion={d.i} total={d.ids.length} onmover={(x) => (d.i = Math.min(d.ids.length - 1, Math.max(0, d.i + x)))} />{/if}{/snippet}
  </ConsultarDialogo>
{:else if dialogo?.tipo === 'bitacora'}
  {@const d = dialogo}
  <BitacoraDialogo tipo="boleto" id={d.ids[d.i]!} oncerrar={cerrarDialogo}>
    {#snippet navegador()}{#if d.ids.length > 1}<NavegadorCola posicion={d.i} total={d.ids.length} onmover={(x) => (d.i = Math.min(d.ids.length - 1, Math.max(0, d.i + x)))} />{/if}{/snippet}
  </BitacoraDialogo>
{:else if dialogo?.tipo === 'cancelar'}
  <CancelarDialogo boleto={dialogo.boleto} onlisto={alTerminar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'revertir'}
  <RevertirDialogo boleto={dialogo.boleto} onlisto={alTerminar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'chequear'}
  <ChequearDialogo boleto={dialogo.boleto} onlisto={alTerminar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'correo'}
  <CorreoDialogo boleto={dialogo.boleto} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'lote'}
  <LoteDialogo accion={dialogo.accion} boletos={dialogo.boletos} onlisto={alTerminar} oncerrar={cerrarDialogo} />
{:else if dialogo?.tipo === 'anular'}
  <AnularDialogo ids={dialogo.ids} onlisto={alTerminar} oncerrar={cerrarDialogo} />
{/if}
{#if bitacoraDe !== null}
  <BitacoraDialogo tipo="boleto" id={bitacoraDe} oncerrar={() => (bitacoraDe = null)} />
{/if}
