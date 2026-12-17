<script lang="ts">
  /**
   * Depósitos de agencia: filtros arriba, la lista paginada en el servidor y,
   * en cada depósito registrado, acreditar o rechazar ahí mismo. Un usuario
   * de agencia solo ve los suyos y no acredita.
   *
   * `?id=` busca ese depósito; `?agencia=&estado=` llega desde Saldos de
   * agencia (lo que tiene por acreditar).
   */
  import { onDestroy, untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import DepositoFormulario from '#lib/agencia/DepositoFormulario.svelte'
  import ResolverDepositoDialogo from '#lib/agencia/ResolverDepositoDialogo.svelte'
  import { fetchDepositos, fetchOpcionesDepositos } from '#lib/agencia/api.ts'
  import { ESTADOS_DEPOSITO, etiquetaEstadoDeposito, filtroDepositosInicial, filtrosDepositosActivos, queryDepositos, type FiltroDepositos } from '#lib/dominio/agencia/depositos.ts'
  import type { DepositoFila, EstadoDeposito, OpcionesDepositos, PaginaDepositos } from '#lib/dominio/agencia/types.ts'
  import { diaISO, fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let opciones = $state.raw<OpcionesDepositos | null>(null)
  let datos = $state.raw<PaginaDepositos | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let filtro = $state<FiltroDepositos>(filtroDepositosInicial())
  let aplicado = $state<FiltroDepositos>(filtroDepositosInicial())
  let pagina = $state(1)
  let porPagina = $state(15)
  let registrar = $state(false)
  let resolver = $state.raw<{ accion: 'acreditar' | 'rechazar'; deposito: DepositoFila } | null>(null)
  let resaltado = $state<number | null>(null)

  const activos = $derived(filtrosDepositosActivos(filtro))
  const puedeAcreditar = $derived(opciones?.puede.acreditar ?? false)
  const dia = (iso: string) => iso.split('-').reverse().join('/')
  const cuando = (iso: string | null) => (iso ? `${fecha(iso)} ${hora(iso)}` : '')
  const rango = $derived.by(() => {
    if (aplicado.id !== null) return `El depósito número ${aplicado.id}`
    return datos ? `Del ${dia(datos.desde)} al ${dia(datos.hasta)}` : ''
  })

  const TONO: Record<EstadoDeposito, string> = {
    registrado: 'bg-ambar-suave text-ambar',
    acreditado: 'bg-jade-suave text-jade',
    rechazado: 'bg-rojo-suave text-rojo',
  }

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
    filtro = filtroDepositosInicial()
    aplicar()
  }
  function alternarEstado(e: EstadoDeposito) {
    filtro.estados = filtro.estados.includes(e) ? filtro.estados.filter((x) => x !== e) : ESTADOS_DEPOSITO.map((x) => x.valor).filter((x) => x === e || filtro.estados.includes(x))
    aplicar()
  }
  const chip = (activa: boolean) => `h-8 rounded-full border px-3 text-sm transition-colors ${activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}`

  // —— Datos ——
  const consulta = $derived(queryDepositos(aplicado, pagina, porPagina))
  let pedido = 0
  let listo = false
  async function cargar() {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const r = await fetchDepositos(consulta)
      if (n !== pedido) return
      datos = r
    } catch (e) {
      if (n === pedido) error = e instanceof HttpError && e.status === 403 ? 'Tu usuario no puede ver los depósitos de agencia.' : textoDeError(e)
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void consulta
    if (listo) untrack(cargar)
  })

  $effect(() => {
    fetchOpcionesDepositos().then(
      (o) => (opciones = o),
      () => (opciones = null),
    )
  })

  // Al entrar, `?id=` o `?agencia=&estado=` fijan el filtro (los pendientes pueden ser viejos: el último año, el máximo del backend).
  $effect(() =>
    untrack(() => {
      const q = urlActual().searchParams
      const entero = (v: string | null) => (v && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
      const id = entero(q.get('id'))
      const agencia = entero(q.get('agencia'))
      const estados = (q.get('estado') ?? '').split(',').filter((e): e is EstadoDeposito => ESTADOS_DEPOSITO.some((x) => x.valor === e))
      listo = true
      if (id === null && agencia === null && !estados.length) return void cargar()
      const hoy = new Date()
      const anual = id === null ? { desde: diaISO(new Date(hoy.getFullYear() - 1, hoy.getMonth(), hoy.getDate() + 1)), hasta: diaISO(hoy) } : {}
      filtro = { ...filtroDepositosInicial(), id, agencia, estados, ...anual }
      aplicar()
      resaltado = id
      void goto(urlActual().pathname, { replace: true, shallow: true })
    }),
  )

  const totalPaginas = $derived(datos ? Math.max(1, Math.ceil(datos.total / porPagina)) : 1)
  const irA = (n: number) => (pagina = Math.min(totalPaginas, Math.max(1, n)))

  function registrado(d: DepositoFila) {
    avisos.exito(`Depósito con boleta ${d.numeroBoleta} registrado.`)
    registrar = false
    resaltado = d.id
    void cargar()
  }
  function resuelto(d: DepositoFila) {
    resaltado = d.id
    void cargar()
  }
</script>

<svelte:head><title>Depósitos de agencia · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Depósitos de agencia</h1>
      <p class="text-sm text-tinta-2" aria-live="polite">{#if datos}{datos.total.toLocaleString('es-GT')} {datos.total === 1 ? 'depósito' : 'depósitos'}. {rango}.{:else if cargando}Buscando…{/if}</p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      {#if activos}<Boton variante="quieto" tam="sm" icono="filter-alt-off-outline" onclick={limpiar}>Quitar los filtros</Boton>{/if}
      <Boton variante="principal" icono="add" disabled={!opciones} onclick={() => (registrar = true)}>Registrar depósito</Boton>
    </div>
  </header>

  <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3 @3xl:p-4" aria-label="Filtros">
    <div class="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Número</span>
        <input type="number" min="1" inputmode="numeric" class="{control} tabular-nums" value={filtro.id ?? ''} oninput={(e) => ((filtro.id = Number(e.currentTarget.value) > 0 ? Number(e.currentTarget.value) : null), aplicarLuego())} />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Desde</span>
        <input type="date" class={control} value={filtro.desde ?? ''} onchange={(e) => ((filtro.desde = e.currentTarget.value || null), filtro.desde || (filtro.hasta = null), aplicar())} />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Hasta</span>
        <input type="date" class={control} min={filtro.desde ?? undefined} disabled={!filtro.desde} value={filtro.hasta ?? ''} onchange={(e) => ((filtro.hasta = e.currentTarget.value || null), aplicar())} />
      </label>
      {#if opciones?.agenciaPropia === null}
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Agencia</span>
          <select class={seleccion} value={filtro.agencia} onchange={(e) => ((filtro.agencia = e.currentTarget.value ? Number(e.currentTarget.value) : null), aplicar())}>
            <option value="">Todas</option>
            {#each opciones.agencias as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Boleta</span>
        <input class={control} placeholder="Contiene" value={filtro.boleta} oninput={(e) => ((filtro.boleta = e.currentTarget.value), aplicarLuego())} onkeydown={(e) => e.key === 'Enter' && aplicar()} />
      </label>
    </div>
    <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estado">
      {#each ESTADOS_DEPOSITO as e (e.valor)}
        <button type="button" class={chip(filtro.estados.includes(e.valor))} aria-pressed={filtro.estados.includes(e.valor)} onclick={() => alternarEstado(e.valor)}>{e.etiqueta}</button>
      {/each}
      {#if !filtro.desde && opciones}<span class="ml-2 text-xs text-tinta-3">Sin fechas se ve un mes antes y uno después de hoy.</span>{/if}
    </div>
  </section>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="relative" aria-busy={cargando}>
    {#if cargando && datos}<div class="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-jade"></div>{/if}

    {#if datos && !datos.items.length}
      <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-center">
        <Icono nombre="savings-outline" tam={32} class="text-tinta-3" />
        <p class="font-medium">Ningún depósito coincide con estos filtros.</p>
        {#if activos}<Boton variante="quieto" tam="sm" onclick={limpiar}>Quitar los filtros</Boton>{/if}
      </div>
    {:else if !datos}
      <div class="flex flex-col gap-2">{#each { length: 6 } as _, i (i)}<div class="h-14 animate-pulse rounded-md bg-realce"></div>{/each}</div>
    {:else}
      <!-- Ancho: tabla -->
      <div class="hidden overflow-x-auto rounded-lg border border-linea bg-papel @5xl:block">
        <table class="w-full border-collapse text-sm">
          <thead class="border-b border-linea text-left text-tinta-2">
            <tr>
              <th scope="col" class="px-3 py-2.5 font-medium">Depósito</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Agencia</th>
              <th scope="col" class="px-3 py-2.5 text-right font-medium">Importe</th>
              <th scope="col" class="px-3 py-2.5 text-right font-medium">Bono</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Registrado</th>
              <th scope="col" class="px-3 py-2.5 font-medium">Estado</th>
              <th scope="col" class="px-3 py-2.5 font-medium"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {#each datos.items as d (d.id)}
              <tr class="border-b border-linea align-top last:border-b-0 {resaltado === d.id ? 'bg-jade-suave' : ''} {d.estado === 'rechazado' ? 'text-tinta-3' : ''}">
                <td class="px-3 py-2.5">
                  <div class="font-semibold">Boleta {d.numeroBoleta}</div>
                  <div class="text-xs text-tinta-3 tabular-nums">Del {dia(d.fecha)}, número {d.id}</div>
                </td>
                <td class="max-w-64 px-3 py-2.5">
                  <div class="truncate font-medium">{d.agencia.nombre}</div>
                  {#if d.motivoRechazo}<div class="truncate text-xs text-rojo" title={d.motivoRechazo}>{d.motivoRechazo}</div>{:else if d.observacion}<div class="truncate text-xs text-tinta-3" title={d.observacion}>{d.observacion}</div>{/if}
                </td>
                <td class="letrero px-3 py-2.5 text-right text-base font-bold whitespace-nowrap tabular-nums">{d.importe.texto}</td>
                <td class="px-3 py-2.5 text-right whitespace-nowrap tabular-nums {d.aplicaBono ? '' : 'text-tinta-3'}">{d.aplicaBono ? d.bono.texto : 'No aplica'}</td>
                <td class="px-3 py-2.5">
                  <div class="whitespace-nowrap">{cuando(d.creadoEn)}</div>
                  <div class="text-xs text-tinta-3">{d.creadoPor ?? ''}</div>
                </td>
                <td class="px-3 py-2.5">
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold {TONO[d.estado]}">{etiquetaEstadoDeposito(d.estado).etiqueta}</span>
                  {#if d.resueltoPor}<div class="mt-1 text-xs whitespace-nowrap text-tinta-3">{d.resueltoPor}, {fecha(d.resueltoEn)}</div>{/if}
                </td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  {#if puedeAcreditar && d.estado === 'registrado'}
                    <Boton tam="sm" icono="check-circle-outline" onclick={() => (resolver = { accion: 'acreditar', deposito: d })}>Acreditar</Boton>
                    <Boton variante="quieto" tam="sm" class="text-rojo" onclick={() => (resolver = { accion: 'rechazar', deposito: d })}>Rechazar</Boton>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Angosto: fichas -->
      <ul class="flex flex-col gap-2 @5xl:hidden">
        {#each datos.items as d (d.id)}
          <li class="flex flex-col gap-1.5 rounded-md border p-3 {resaltado === d.id ? 'border-jade bg-jade-suave' : 'border-linea bg-papel'} {d.estado === 'rechazado' ? 'text-tinta-3' : ''}">
            <span class="flex items-center justify-between gap-2">
              <span class="truncate font-semibold">{d.agencia.nombre}</span>
              <span class="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold {TONO[d.estado]}">{etiquetaEstadoDeposito(d.estado).etiqueta}</span>
            </span>
            <span class="flex items-baseline justify-between gap-2">
              <span class="truncate text-sm">Boleta {d.numeroBoleta}, del {dia(d.fecha)}</span>
              <span class="letrero shrink-0 text-lg font-bold tabular-nums">{d.importe.texto}</span>
            </span>
            <span class="text-xs text-tinta-3">{d.aplicaBono ? `Bono de ${d.bono.texto}` : 'Sin bono'}{d.creadoPor ? `, registró ${d.creadoPor}` : ''}</span>
            {#if d.motivoRechazo}<span class="text-xs text-rojo">{d.motivoRechazo}</span>{/if}
            {#if puedeAcreditar && d.estado === 'registrado'}
              <span class="mt-1 flex gap-2">
                <Boton tam="sm" icono="check-circle-outline" class="flex-1" onclick={() => (resolver = { accion: 'acreditar', deposito: d })}>Acreditar</Boton>
                <Boton variante="quieto" tam="sm" class="flex-1 text-rojo" onclick={() => (resolver = { accion: 'rechazar', deposito: d })}>Rechazar</Boton>
              </span>
            {/if}
          </li>
        {/each}
      </ul>

      <nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Páginas">
        <label class="flex items-center gap-2 text-sm text-tinta-2">
          Por página
          <select class="{seleccion} h-9 w-20" value={porPagina} onchange={(e) => ((porPagina = Number(e.currentTarget.value)), (pagina = 1))}>
            {#each opciones?.porPagina ?? [10, 15, 25, 50, 100] as n (n)}<option value={n}>{n}</option>{/each}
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

{#if registrar && opciones}
  <Dialogo titulo="Registrar depósito de agencia" ancho="lg" bind:abierto={() => true, (v) => !v && (registrar = false)}>
    <DepositoFormulario {opciones} agenciaInicial={aplicado.agencia} onregistrado={registrado}>
      {#snippet acciones()}<Boton variante="quieto" onclick={() => (registrar = false)}>Cerrar</Boton>{/snippet}
    </DepositoFormulario>
  </Dialogo>
{/if}

{#if resolver}
  <ResolverDepositoDialogo accion={resolver.accion} deposito={resolver.deposito} onlisto={resuelto} oncerrar={() => (resolver = null)} />
{/if}
