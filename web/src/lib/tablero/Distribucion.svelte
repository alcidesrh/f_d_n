<script lang="ts">
  /**
   * Cómo se reparte lo vendido en un día o un rango (por defecto, hoy): por
   * canal, por punto de venta, por usuario o por operación. Barras ordenadas
   * de mayor a menor, en un solo tono (en la vista por canal, con el color de
   * cada canal al lado): se comparan largos, no ángulos. Las 8 mayores y el
   * resto a un clic. La vista y las empresas se recuerdan; el día no. Si el
   * rango llega a hoy, se actualiza sola cada 5 minutos mientras se mira.
   */
  import { onDestroy, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { diaDe, elegirEmpresas, inicioDeMes, lunesDe, sumarDias } from '#lib/dominio/tablero/dias.ts'
  import { dinero, numero, parte, rango as rotuloRango } from '#lib/dominio/tablero/formato.ts'
  import { ordenar, type Porcion } from '#lib/dominio/tablero/porciones.ts'
  import type { Canal, DistribucionVentas, TipoBoleto } from '#lib/dominio/tablero/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { fetchDistribucion } from './api.ts'
  import Panel from './Panel.svelte'

  let { clave }: { clave: string } = $props()

  type Vista = 'venta' | 'estacion' | 'usuario' | 'tipo'
  const VISTAS: { id: Vista; nombre: string; titulo: string; resto: string }[] = [
    { id: 'venta', nombre: 'Canal', titulo: 'por canal', resto: 'canales' },
    { id: 'estacion', nombre: 'Punto de venta', titulo: 'por punto de venta', resto: 'puntos de venta' },
    { id: 'usuario', nombre: 'Usuario', titulo: 'por usuario', resto: 'usuarios' },
    { id: 'tipo', nombre: 'Operación', titulo: 'por operación', resto: 'operaciones' },
  ]
  const VENDIDO = 'Lo vendido son los boletos cobrados, también los de pasajeros que no se presentaron; no cuentan anulados, reasignados, cortesías ni vouchers.'
  const AYUDAS: Record<Vista, string> = {
    venta: `Por canal: taquillas, agencias y página web. ${VENDIDO}`,
    estacion: `Cada estación con su nombre y su sigla; la página y las agencias, como dos puntos más. ${VENDIDO}`,
    usuario: `Cada usuario que vendió (la página vende con el usuario "web"). ${VENDIDO}`,
    tipo: 'Boletos de las ventas del periodo, cada uno en una sola operación: anulados y reasignados por su estado; de los demás, cortesías y vouchers por no cobrarse; cancelados, los cobrados que no se presentaron. Cobrados incluye los pospuestos de la página.',
  }
  const CANALES: Record<Canal, string> = { estacion: 'Taquilla', agencia: 'Agencias', web: 'Página web' }
  const COLOR_CANAL: Record<Canal, string> = { estacion: 'bg-canal-estacion', agencia: 'bg-canal-agencia', web: 'bg-canal-web' }
  const TIPOS: Record<TipoBoleto, { nombre: string; detalle: string }> = {
    cobrado: { nombre: 'Cobrados', detalle: 'Se cobraron y siguen vigentes' },
    anulado: { nombre: 'Anulados', detalle: 'Se anuló la compra' },
    reasignado: { nombre: 'Reasignados', detalle: 'Pasaron a otro asiento o salida' },
    cortesia: { nombre: 'Cortesías', detalle: 'Emitidos sin cobro' },
    cancelado: { nombre: 'Cancelados', detalle: 'El pasajero no se presentó' },
    voucher: { nombre: 'Vouchers', detalle: 'Del sistema anterior, sin cobro' },
  }
  const MOSTRAR = 8
  const ACTUALIZAR_MS = 5 * 60_000
  const conBoletos = (n: number) => `${numero(n)} ${n === 1 ? 'boleto' : 'boletos'}`

  function leer(): { vista: Vista; empresas: number[] } {
    try {
      const p = JSON.parse(localStorage.getItem(clave) ?? '{}') as { vista?: string; empresas?: unknown }
      return {
        vista: VISTAS.some((v) => v.id === p.vista) ? (p.vista as Vista) : 'venta',
        empresas: Array.isArray(p.empresas) ? p.empresas.filter((x): x is number => typeof x === 'number') : [],
      }
    } catch {
      return { vista: 'venta', empresas: [] }
    }
  }
  const inicial = leer()
  let vista = $state<Vista>(inicial.vista)
  let elegidas = $state<number[]>(inicial.empresas)
  const primerDia = diaDe(new Date())
  let hoy = $state(primerDia)
  let desde = $state(primerDia)
  let hasta = $state(primerDia)
  let datos = $state<DistribucionVentas | null>(null)
  let error = $state('')
  let cargando = $state(false)
  let todos = $state(false)

  type Atajo = 'hoy' | 'ayer' | 'semana' | 'mes'
  const ATAJOS: { id: Atajo; nombre: string }[] = [
    { id: 'hoy', nombre: 'Hoy' },
    { id: 'ayer', nombre: 'Ayer' },
    { id: 'semana', nombre: 'Esta semana' },
    { id: 'mes', nombre: 'Este mes' },
  ]
  const rangoDe = (a: Atajo): [string, string] =>
    a === 'hoy' ? [hoy, hoy] : a === 'ayer' ? [sumarDias(hoy, -1), sumarDias(hoy, -1)] : a === 'semana' ? [lunesDe(hoy), hoy] : [inicioDeMes(hoy), hoy]
  const atajo = $derived(ATAJOS.find((a) => { const [d, h] = rangoDe(a.id); return d === desde && h === hasta })?.id ?? null)

  const consulta = $derived({ desde, hasta: hasta < desde ? desde : hasta, empresas: elegidas })
  let pedido = 0
  async function cargar(silencioso = false) {
    const n = ++pedido
    const { desde: d, hasta: h, empresas } = consulta
    cargando = true
    if (!silencioso) error = ''
    try {
      const r = await fetchDistribucion(d, h, empresas, silencioso)
      if (n !== pedido) return
      datos = r
      error = ''
    } catch (e) {
      if (n !== pedido) return
      if (!silencioso || !datos) error = `No se pudo cargar la distribución: ${textoDeError(e)}`
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void consulta
    untrack(() => cargar())
  })
  $effect(() => {
    const p = { vista, empresas: elegidas }
    try {
      localStorage.setItem(clave, JSON.stringify(p))
    } catch {
      /* sin almacenamiento: solo no se recuerda */
    }
  })
  $effect(() => {
    void vista
    todos = false
  })

  const temporizador = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    const nuevoHoy = diaDe(new Date())
    // Pasada la medianoche, "hoy" sigue siendo hoy.
    if (nuevoHoy !== hoy) {
      if (desde === hoy && hasta === hoy) [desde, hasta] = [nuevoHoy, nuevoHoy]
      hoy = nuevoHoy
    } else if (consulta.hasta >= hoy) void cargar(true)
  }, ACTUALIZAR_MS)
  onDestroy(() => clearInterval(temporizador))

  const PORCIONES: Record<Vista, (d: DistribucionVentas) => (Porcion & { canal?: Canal })[]> = {
    venta: (d) => d.canales.map((c) => ({ clave: c.canal, etiqueta: CANALES[c.canal], nombre: CANALES[c.canal], valor: c.monto, detalle: conBoletos(c.boletos), canal: c.canal })),
    estacion: (d) => d.estaciones.map((e) => ({ clave: e.clave, etiqueta: e.nombre, nombre: e.canal === 'estacion' ? e.sigla : '', valor: e.monto, detalle: conBoletos(e.boletos), canal: e.canal })),
    usuario: (d) => d.usuarios.map((u) => ({ clave: u.clave, etiqueta: u.nombre || u.usuario, nombre: u.usuario, valor: u.monto, detalle: conBoletos(u.boletos) })),
    tipo: (d) => d.tipos.map((t) => ({ clave: t.tipo, etiqueta: TIPOS[t.tipo].nombre, nombre: TIPOS[t.tipo].detalle, valor: t.boletos, detalle: t.monto ? dinero(t.monto, true) : undefined })),
  }
  const filas = $derived(datos ? (ordenar(PORCIONES[vista](datos)) as (Porcion & { canal?: Canal })[]) : [])
  const total = $derived(filas.reduce((s, f) => s + f.valor, 0))
  const mayor = $derived(filas[0]?.valor ?? 0)
  const visibles = $derived(todos ? filas : filas.slice(0, MOSTRAR))
  const formato = (v: number) => (vista === 'tipo' ? numero(v) : dinero(v, true))
  const vistaActual = $derived(VISTAS.find((v) => v.id === vista)!)
  const subtitulo = $derived(desde === hasta ? (desde === hoy ? 'Lo vendido hoy' : `Lo vendido el ${rotuloRango(desde, desde)}`) : `Lo vendido del ${rotuloRango(desde, consulta.hasta)}`)

  function marcar(id: number, si: boolean) {
    if (!datos) return
    const todas = datos.empresas.map((e) => e.id)
    const base = elegidas.length ? elegidas : todas
    if (!si && base.length === 1) return // al menos una
    elegidas = elegirEmpresas(si ? [...base, id] : base.filter((x) => x !== id), todas)
  }
  const marcada = (id: number) => !elegidas.length || elegidas.includes(id)
</script>

<Panel titulo="Distribución de la venta {vistaActual.titulo}" {subtitulo} ayuda={AYUDAS[vista]} class="rounded-lg border border-linea bg-papel p-5">
  {#snippet acciones()}
    <Segmentado opciones={VISTAS} valor={vista} onelegir={(v) => (vista = v)} etiqueta="Ver la venta por" class="max-w-full overflow-x-auto" />
  {/snippet}

  <div class="flex flex-wrap items-end gap-x-4 gap-y-3">
    <Segmentado opciones={ATAJOS} valor={atajo ?? ('' as Atajo)} onelegir={(a) => ([desde, hasta] = rangoDe(a))} etiqueta="Periodo de venta" />
    <div class="flex items-center gap-2 text-sm">
      <label class="sr-only" for="dist-desde">Desde</label>
      <input id="dist-desde" type="date" class="{control} h-9 w-40" max={hoy} value={desde} onchange={(e) => { const v = e.currentTarget.value; if (v) { desde = v; if (hasta < v) hasta = v } }} />
      <span class="text-tinta-3" aria-hidden="true">a</span>
      <label class="sr-only" for="dist-hasta">Hasta</label>
      <input id="dist-hasta" type="date" class="{control} h-9 w-40" min={desde} max={hoy} value={hasta} onchange={(e) => { const v = e.currentTarget.value; if (v) hasta = v }} />
    </div>
    {#if datos && datos.empresas.length > 1}
      <fieldset class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <legend class="sr-only">Empresas</legend>
        {#each datos.empresas as e (e.id)}
          <label class="inline-flex items-center gap-1.5"><input type="checkbox" class="size-4 accent-[var(--jade)]" checked={marcada(e.id)} onchange={(ev) => marcar(e.id, ev.currentTarget.checked)} />{e.nombre}</label>
        {/each}
      </fieldset>
    {/if}
  </div>

  {#if error}
    <p class="flex items-center gap-2 rounded-md bg-rojo-suave px-3 py-2 text-sm text-rojo" role="alert"><Icono nombre="error" tam={18} />{error}</p>
  {:else if datos && !filas.length}
    <p class="py-8 text-center text-sm text-tinta-3">No hubo venta en ese periodo.</p>
  {:else if datos}
    <div class="flex flex-col gap-3 transition-opacity {cargando ? 'opacity-60' : ''}" aria-busy={cargando}>
      <p class="flex flex-wrap items-baseline gap-x-3">
        <span class="letrero text-4xl leading-none font-bold tabular-nums" title={vista === 'tipo' ? undefined : dinero(total)}>{formato(total)}</span>
        <span class="text-sm text-tinta-2">{vista === 'tipo' ? 'boletos en total' : conBoletos(datos.total.boletos)}</span>
      </p>
      <ol class="flex flex-col">
        {#each visibles as f (f.clave)}
          <li class="group grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-sm py-1.5 hover:bg-realce/60 @max-lg:grid-cols-[minmax(0,1fr)_auto] @max-lg:gap-y-1" title="{f.etiqueta}: {formato(f.valor)}, {parte(f.valor / total)}{f.detalle ? `, ${f.detalle}` : ''}">
            <span class="flex min-w-0 items-center gap-2">
              {#if vista === 'venta' && f.canal}<span class="size-2.5 shrink-0 rounded-full {COLOR_CANAL[f.canal]}" aria-hidden="true"></span>{/if}
              <span class="truncate font-medium">{f.etiqueta}</span>
              {#if f.nombre && f.nombre !== f.etiqueta}<span class="truncate text-xs text-tinta-3">{f.nombre}</span>{/if}
            </span>
            <span class="h-3 rounded-r-[4px] bg-jade/85 group-hover:bg-jade @max-lg:col-span-2 @max-lg:row-start-2" style:width="{Math.max(1, (f.valor / mayor) * 100)}%" aria-hidden="true"></span>
            <span class="text-right text-sm tabular-nums"><span class="font-semibold">{formato(f.valor)}</span> <span class="text-tinta-3">{parte(f.valor / total)}</span></span>
          </li>
        {/each}
      </ol>
      {#if filas.length > MOSTRAR}
        <button type="button" class="self-start text-sm font-medium text-jade underline-offset-2 hover:underline" onclick={() => (todos = !todos)}>
          {todos ? `Ver solo los ${MOSTRAR} primeros` : `Ver los ${filas.length} ${vistaActual.resto}`}
        </button>
      {/if}
    </div>
  {:else}
    <div class="h-40 animate-pulse rounded-md bg-realce" aria-label="Cargando la distribución"></div>
  {/if}
</Panel>
