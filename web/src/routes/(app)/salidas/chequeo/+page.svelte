<script lang="ts">
  /**
   * Chequear boletos por salida (ADR-032): primero, las salidas por atender
   * como una lista para tocar; elegida una (`?salida=id`), su cabecera con
   * lo que se puede hacer (abordar, iniciar, finalizar, manifiestos) y sus
   * boletos, cada uno con «Presente» y «No vino». Las marcas se guardan
   * juntas desde la barra de abajo; el escáner chequea al leer. Una venta o
   * una anulación durante el abordaje llega sola (Mercure).
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onDestroy, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { suscribir } from '#lib/api/mercure.ts'
  import EscanerDialogo from '#lib/abordaje/EscanerDialogo.svelte'
  import { abordarSalida, chequearBoletos, fetchDetalleAbordaje, fetchSalidasAbordaje, finalizarSalida, iniciarSalida } from '#lib/abordaje/api.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import { acciones, alternar, conteo, empresasDe, estadosDe, filtrarSalidas, marcarTodos, seleccion, vigentes, type Marca, type Marcas } from '#lib/dominio/abordaje/chequeo.ts'
  import type { BoletoAbordaje, DetalleAbordaje, PuedeAbordaje, SalidaAbordaje } from '#lib/dominio/abordaje/types.ts'
  import { ESTADOS, etiquetaEstado } from '#lib/dominio/salida/filtro.ts'
  import type { EstadoSalida } from '#lib/dominio/salida/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import EstadoSalidaPastilla from '#lib/salida/EstadoSalida.svelte'
  import { diaCorto, horaCorta } from '#lib/salida/formato.ts'
  import { abrirManifiesto, MANIFIESTOS } from '#lib/salida/manifiesto.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const ESTADO_BOLETO: Record<string, string> = { chequeado: 'Chequeado', transito: 'En ruta', finalizado: 'Llegó' }
  type Operacion = 'abordar' | 'chequear' | 'iniciar' | 'finalizar'

  let lista = $state.raw<SalidaAbordaje[]>([])
  let puede = $state.raw<PuedeAbordaje | null>(null)
  let cargandoLista = $state(false)
  let errorLista = $state('')
  let detalle = $state.raw<DetalleAbordaje | null>(null)
  let cargando = $state(false)
  let marcas = $state<Marcas>({})
  let operando = $state<Operacion | null>(null)
  let confirmar = $state<'chequear' | 'iniciar' | 'finalizar' | null>(null)
  let bitacora = $state(false)
  let escaner = $state(false)
  let buscar = $state('')
  let filtroEmpresas = $state<string[]>([])
  let filtroEstados = $state<EstadoSalida[]>([])

  const salidaId = $derived.by(() => {
    const n = Number(page.url.searchParams.get('salida'))
    return Number.isInteger(n) && n > 0 ? n : null
  })
  const elegir = (id: number | null) => goto(id === null ? '/salidas/chequeo' : `/salidas/chequeo?salida=${id}`, { replace: id === null })

  // —— Salidas por atender ——
  const empresas = $derived(empresasDe(lista))
  const estados = $derived(estadosDe(lista, ESTADOS.map((e) => e.valor)))
  const porEstado = $derived.by(() => {
    const n: Partial<Record<EstadoSalida, number>> = {}
    for (const s of filtrarSalidas(lista, { empresas: filtroEmpresas, estados: [] })) n[s.estado] = (n[s.estado] ?? 0) + 1
    return n
  })
  const normal = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const visibles = $derived.by(() => {
    const q = normal(buscar.trim())
    return filtrarSalidas(lista, { empresas: filtroEmpresas, estados: filtroEstados }).filter((s) => !q || normal([s.ruta, s.empresa, s.bus, String(s.id), horaCorta(s.fecha)].filter(Boolean).join(' ')).includes(q))
  })
  const alternarEn = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])
  // Una recarga puede dejar fuera una empresa o un estado elegido.
  $effect(() => {
    const e = empresas
    const s = estados
    untrack(() => {
      filtroEmpresas = filtroEmpresas.filter((x) => e.includes(x))
      filtroEstados = filtroEstados.filter((x) => s.includes(x))
    })
  })

  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 && !(e.body as { error?: string } | null)?.error ? 'No tienes permiso para esto.' : textoDeError(e))

  async function cargarLista(silencioso = false) {
    if (!silencioso) cargandoLista = true
    errorLista = ''
    try {
      const r = await fetchSalidasAbordaje(silencioso)
      lista = r.items
      puede = r.puede
    } catch (e) {
      if (!silencioso) errorLista = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para chequear boletos ni abordar salidas.' : mensaje(e)
    } finally {
      cargandoLista = false
    }
  }

  // —— La salida elegida ——
  let pedido = 0
  async function cargarDetalle(silencioso = false) {
    const id = salidaId
    const n = ++pedido
    if (id === null) {
      detalle = null
      return
    }
    if (!silencioso) cargando = true
    try {
      const d = await fetchDetalleAbordaje(id, silencioso)
      if (n !== pedido) return
      detalle = d
      marcas = vigentes(marcas, d.boletos)
    } catch (e) {
      if (n !== pedido || silencioso) return
      detalle = null
      avisos.error(mensaje(e))
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void salidaId
    untrack(() => {
      marcas = {}
      void cargarDetalle()
    })
  })
  $effect(() => {
    void cargarLista()
  })
  // Una venta, anulación o reasignación durante el abordaje cambia la lista de boletos.
  $effect(() => {
    const topico = detalle?.topico
    if (!topico) return
    return suscribir(topico, () => void cargarDetalle(true))
  })
  // Sin Mercure, igual se ve lo de otros puestos: cada 30 segundos.
  const refresco = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    if (salidaId) void cargarDetalle(true)
    else void cargarLista(true)
  }, 30_000)
  onDestroy(() => clearInterval(refresco))

  const cuenta = $derived(conteo(detalle?.boletos ?? []))
  const chequeables = $derived(detalle?.boletos.filter((b) => b.chequeable).length ?? 0)
  const hayMarcas = $derived(Object.keys(marcas).length > 0)
  const envio = $derived(seleccion(marcas))
  const hacer = $derived(detalle && puede ? acciones(detalle.salida, puede) : { abordar: false, iniciar: false, finalizar: false })

  const marcar = (id: number, m: Marca) => (marcas = alternar(marcas, id, m))

  async function operar<T>(op: Operacion, accion: () => Promise<T>): Promise<T | null> {
    operando = op
    try {
      return await accion()
    } catch (e) {
      avisos.error(mensaje(e))
      return null
    } finally {
      operando = null
      confirmar = null
      void cargarDetalle(true)
      void cargarLista(true)
    }
  }
  async function abordar() {
    const d = detalle
    if (!d) return
    if (await operar('abordar', () => abordarSalida(d.salida.id))) avisos.exito('La salida está abordando: ya se pueden chequear los boletos.')
  }
  async function guardar() {
    const d = detalle
    if (!d) return
    const s = envio
    const r = await operar('chequear', () => chequearBoletos(d.salida.id, s))
    if (!r) return
    marcas = {}
    avisos.exito([`${r.chequeados} ${r.chequeados === 1 ? 'boleto chequeado' : 'boletos chequeados'}`, r.cancelados ? `${r.cancelados} no ${r.cancelados === 1 ? 'vino' : 'vinieron'}` : ''].filter(Boolean).join(', ') + '.')
  }
  async function iniciar() {
    const d = detalle
    if (!d) return
    const r = await operar('iniciar', () => iniciarSalida(d.salida.id))
    if (r) avisos.exito(`Salida iniciada: ${r.enTransito} en ruta${r.cancelados ? `, ${r.cancelados} no ${r.cancelados === 1 ? 'vino' : 'vinieron'}` : ''}.`)
  }
  async function finalizar() {
    const d = detalle
    if (!d) return
    const r = await operar('finalizar', () => finalizarSalida(d.salida.id))
    if (r) avisos.exito(`Salida finalizada: ${r.finalizados} ${r.finalizados === 1 ? 'viaje terminado' : 'viajes terminados'}${r.cancelados ? `, ${r.cancelados} no ${r.cancelados === 1 ? 'vino' : 'vinieron'}` : ''}.`)
  }

  const chip = (activa: boolean) => `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}`
  const fila = (b: BoletoAbordaje) => (marcas[b.id] === 'si' ? 'bg-jade-suave' : marcas[b.id] === 'no' ? 'bg-rojo-suave' : b.estado === 'emitido' && !b.chequeable ? 'text-tinta-3' : '')
  const pendiente = (b: BoletoAbordaje) => b.estado === 'emitido'
</script>

<svelte:head><title>Chequear boletos · Fuentes del Norte</title></svelte:head>

{#snippet marcador(b: BoletoAbordaje)}
  {#if pendiente(b) && puede?.chequear}
    <div class="grid grid-cols-2 gap-1 rounded-md bg-realce p-0.5" role="group" aria-label="Asiento {b.asiento}">
      <button type="button" disabled={!b.chequeable} aria-pressed={marcas[b.id] === 'si'} class="flex h-9 items-center justify-center gap-1 rounded-[calc(5px*var(--ap-esquinas))] px-3 text-sm font-medium disabled:opacity-40 {marcas[b.id] === 'si' ? 'bg-jade text-sobre-jade shadow-sm' : 'text-tinta-2 hover:text-tinta'}" onclick={() => marcar(b.id, 'si')}><Icono nombre="check" tam={17} />Presente</button>
      <button type="button" disabled={!b.chequeable} aria-pressed={marcas[b.id] === 'no'} class="flex h-9 items-center justify-center gap-1 rounded-[calc(5px*var(--ap-esquinas))] px-3 text-sm font-medium disabled:opacity-40 {marcas[b.id] === 'no' ? 'bg-rojo text-papel shadow-sm' : 'text-tinta-2 hover:text-tinta'}" onclick={() => marcar(b.id, 'no')}><Icono nombre="close" tam={17} />No vino</button>
    </div>
  {:else if !pendiente(b)}
    <span class="inline-flex items-center gap-1 text-sm font-medium text-jade"><Icono nombre="how-to-reg" tam={18} />{ESTADO_BOLETO[b.estado]}</span>
  {/if}
{/snippet}

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-5 pb-6 lg:px-8">
  {#if salidaId === null}
    <header>
      <h1 class="letrero text-3xl font-bold">Chequear boletos</h1>
      <p class="text-sm text-tinta-2">Elige la salida que estás atendiendo.</p>
    </header>

    <section class="flex flex-col gap-3" aria-label="Salidas por atender">
      <div class="flex items-center gap-2">
        <input type="search" class="{control} flex-1" placeholder="Buscar por ruta, bus, hora o número" bind:value={buscar} aria-label="Buscar salida" />
        <button type="button" class="grid size-10 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={() => cargarLista()}><Icono nombre="refresh" class={cargandoLista ? 'animate-spin' : ''} /></button>
      </div>
      {#if empresas.length > 1}
        <div class="flex flex-wrap gap-2" role="group" aria-label="Empresa">
          {#each empresas as e (e)}<button type="button" class={chip(filtroEmpresas.includes(e))} aria-pressed={filtroEmpresas.includes(e)} onclick={() => (filtroEmpresas = alternarEn(filtroEmpresas, e))}>{e}</button>{/each}
        </div>
      {/if}
      {#if estados.length > 1}
        <div class="flex flex-wrap gap-2" role="group" aria-label="Estado">
          {#each estados as e (e)}
            {@const activa = filtroEstados.includes(e)}
            <button type="button" class={chip(activa)} aria-pressed={activa} onclick={() => (filtroEstados = alternarEn(filtroEstados, e))}>{etiquetaEstado(e).etiqueta}<span class="tabular-nums {activa ? 'text-papel/70' : 'text-tinta-3'}">{porEstado[e] ?? 0}</span></button>
          {/each}
        </div>
      {/if}
      {#if errorLista}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{errorLista}</p>{/if}

      {#if cargandoLista && !lista.length}
        <div class="flex flex-col gap-2">{#each { length: 4 } as _, i (i)}<div class="h-16 animate-pulse rounded-md bg-realce"></div>{/each}</div>
      {:else if !visibles.length && !errorLista}
        <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-12 text-center">
          <Icono nombre="fact-check-outline" tam={32} class="text-tinta-3" />
          <p class="font-medium">{lista.length ? 'Ninguna salida coincide.' : 'No hay salidas por atender ahora.'}</p>
        </div>
      {:else}
        <ul class="flex flex-col gap-2">
          {#each visibles as s (s.id)}
            <li>
              <button type="button" class="flex w-full items-center gap-3 rounded-md border border-linea bg-papel p-3 text-left hover:border-linea-2" onclick={() => elegir(s.id)}>
                <span class="flex w-16 shrink-0 flex-col border-r border-dashed border-linea-2 pr-3">
                  <span class="letrero text-xl leading-none font-bold tabular-nums">{horaCorta(s.fecha)}</span>
                  <span class="mt-1 text-xs text-tinta-2">{diaCorto(s.fecha)}</span>
                </span>
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span class="truncate font-medium">{s.ruta}</span>
                  <span class="truncate text-sm text-tinta-2">{[s.bus ? `Bus ${s.bus}` : 'Sin bus', s.empresa].filter(Boolean).join(', ')}</span>
                </span>
                <EstadoSalidaPastilla estado={s.estado} />
                <Icono nombre="chevron-right" class="text-tinta-3" />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {:else}
    <div>
      <button type="button" class="-ml-2 inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-tinta-2 hover:bg-realce" onclick={() => elegir(null)}><Icono nombre="arrow-back" tam={18} />Otra salida</button>
    </div>

    {#if cargando && !detalle}
      <div class="h-40 animate-pulse rounded-lg bg-realce"></div>
    {:else if detalle}
      {@const s = detalle.salida}
      <!-- La salida: en la tabla de salidas de la terminal -->
      <section class="flex flex-col gap-4 rounded-lg bg-asfalto p-4 text-sobre-asfalto @2xl:p-5" aria-label="Salida {s.id}">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="flex flex-wrap items-baseline gap-x-3">
              <span class="letrero text-5xl leading-none font-bold tabular-nums">{horaCorta(s.fecha)}</span>
              <span class="text-sm opacity-80">{diaCorto(s.fecha)}</span>
            </p>
            <h1 class="mt-2 text-lg font-semibold">{s.ruta}</h1>
            <p class="text-sm opacity-75">{[s.bus ? `Bus ${s.bus}` : 'Sin bus', s.empresa, `Salida ${s.id}`].filter(Boolean).join(', ')}</p>
          </div>
          <dl class="grid grid-cols-3 gap-x-6 text-center">
            <div><dt class="text-xs opacity-75">Boletos</dt><dd class="letrero text-3xl font-bold tabular-nums">{cuenta.total}</dd></div>
            <div><dt class="text-xs opacity-75">A bordo</dt><dd class="letrero text-3xl font-bold text-jade-asfalto tabular-nums">{cuenta.abordo}</dd></div>
            <div><dt class="text-xs opacity-75">Sin chequear</dt><dd class="letrero text-3xl font-bold tabular-nums">{cuenta.pendientes}</dd></div>
          </dl>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-sobre-asfalto/15 px-2.5 py-0.5 text-sm font-semibold">{etiquetaEstado(s.estado).etiqueta}</span>
          <span class="flex-1"></span>
          {#if hacer.abordar}<Boton variante="principal" icono="login" ocupado={operando === 'abordar'} onclick={abordar}>Abordar</Boton>{/if}
          {#if hacer.iniciar}<Boton variante="principal" icono="departure-board-outline" disabled={hayMarcas} title={hayMarcas ? 'Guarda o descarta el chequeo antes de iniciar' : undefined} onclick={() => (confirmar = 'iniciar')}>Iniciar salida</Boton>{/if}
          {#if hacer.finalizar}<Boton variante="principal" icono="flag-outline" disabled={hayMarcas} title={hayMarcas ? 'Guarda o descarta el chequeo antes de finalizar' : undefined} onclick={() => (confirmar = 'finalizar')}>Finalizar salida</Boton>{/if}
        </div>
      </section>

      <div class="flex flex-wrap items-center gap-1">
        {#if puede?.manifiestos}
          {#each MANIFIESTOS as m (m.tipo)}<Boton variante="quieto" tam="sm" icono={m.icono} onclick={() => abrirManifiesto(s.id, m.tipo)}>{m.etiqueta}</Boton>{/each}
        {/if}
        <Boton variante="quieto" tam="sm" icono="history" onclick={() => (bitacora = true)}>Bitácora</Boton>
        <button type="button" class="ml-auto grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={() => (cargarDetalle(), cargarLista(true))}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
      </div>

      {#if !detalle.chequeable && detalle.motivo}
        <p class="flex items-start gap-2 rounded-md bg-realce p-3 text-sm text-tinta-2"><Icono nombre="info-outline" tam={18} class="mt-px" />{detalle.motivo}</p>
      {/if}

      <section class="flex flex-col gap-3" aria-label="Boletos">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-semibold">Boletos</h2>
          {#if chequeables > 0 && puede?.chequear}
            <div class="flex flex-wrap gap-1">
              <Boton tam="sm" icono="qr-code-scanner" disabled={hayMarcas} title={hayMarcas ? 'Guarda o descarta el chequeo antes de escanear' : undefined} onclick={() => (escaner = true)}>Escanear</Boton>
              <Boton variante="quieto" tam="sm" icono="done-all" onclick={() => (marcas = marcarTodos(marcas, detalle!.boletos, 'si'))}>Todos presentes</Boton>
            </div>
          {/if}
        </div>

        {#if !detalle.boletos.length}
          <p class="rounded-lg border border-dashed border-linea-2 py-10 text-center text-sm text-tinta-2">La salida no tiene boletos por chequear.</p>
        {:else}
          <ul class="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
            {#each detalle.boletos as b (b.id)}
              <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors {fila(b)}">
                <span class="letrero grid w-10 shrink-0 place-items-center text-2xl leading-none font-bold tabular-nums" aria-label="Asiento {b.asiento}">{b.asiento}</span>
                <span class="min-w-0 flex-1 basis-48">
                  <span class="block truncate font-medium">{b.cliente ?? 'Sin nombre'}</span>
                  <span class="block truncate text-sm text-tinta-2">{b.sube ?? '—'} → {b.baja ?? '—'}</span>
                  <span class="block truncate text-xs text-tinta-3">{b.documento ?? 'Sin documento'}, boleto {b.id}</span>
                </span>
                <span class="ml-auto">{@render marcador(b)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  {/if}
</div>

{#if detalle && hayMarcas}
  <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-linea bg-papel/95 backdrop-blur lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]" role="toolbar" aria-label="Chequeo sin guardar">
    <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-2 lg:px-8">
      <span class="text-sm"><span class="font-semibold tabular-nums">{envio.si.length}</span> {envio.si.length === 1 ? 'presente' : 'presentes'}{#if envio.no.length}, <span class="font-semibold text-rojo tabular-nums">{envio.no.length}</span> no {envio.no.length === 1 ? 'vino' : 'vinieron'}{/if}</span>
      <span class="flex-1"></span>
      <Boton variante="quieto" tam="sm" onclick={() => (marcas = {})}>Descartar</Boton>
      <Boton variante="principal" tam="sm" icono="check" ocupado={operando === 'chequear'} onclick={() => (envio.no.length ? (confirmar = 'chequear') : guardar())}>Guardar chequeo</Boton>
    </div>
  </div>
{/if}

{#if confirmar === 'chequear'}
  <Confirmar titulo="¿Guardar el chequeo?" accion="Guardar" variante="peligro" ocupado={operando === 'chequear'} onaceptar={guardar} oncerrar={() => (confirmar = null)}>
    <p>{envio.no.length === 1 ? 'Un boleto queda' : `${envio.no.length} boletos quedan`} como «no se presentó»: se libera el asiento y desde aquí no se deshace.</p>
  </Confirmar>
{:else if confirmar === 'iniciar'}
  <Confirmar titulo="¿Iniciar la salida?" accion="Iniciar salida" ocupado={operando === 'iniciar'} onaceptar={iniciar} oncerrar={() => (confirmar = null)}>
    <p>Los boletos chequeados pasan a en ruta y ya no se vende en esta salida.</p>
    {#if cuenta.pendientesOrigen}<p class="font-medium text-rojo">{cuenta.pendientesOrigen === 1 ? 'Un boleto sin chequear que sube' : `${cuenta.pendientesOrigen} boletos sin chequear que suben`} en el origen {cuenta.pendientesOrigen === 1 ? 'queda' : 'quedan'} como «no se presentó» y libera{cuenta.pendientesOrigen === 1 ? '' : 'n'} su asiento.</p>{/if}
  </Confirmar>
{:else if confirmar === 'finalizar'}
  <Confirmar titulo="¿Finalizar la salida?" accion="Finalizar salida" ocupado={operando === 'finalizar'} onaceptar={finalizar} oncerrar={() => (confirmar = null)}>
    <p>La salida llegó a su destino: los boletos en ruta quedan terminados. Una salida finalizada ya no se cambia.</p>
    {#if cuenta.pendientes}<p class="font-medium text-rojo">{cuenta.pendientes === 1 ? 'Un boleto que nadie chequeó queda' : `${cuenta.pendientes} boletos que nadie chequeó quedan`} como «no se presentó».</p>{/if}
  </Confirmar>
{/if}
{#if escaner && detalle}<EscanerDialogo salidaId={detalle.salida.id} onchequeado={() => cargarDetalle(true)} oncerrar={() => (escaner = false)} />{/if}
{#if bitacora && detalle}<BitacoraDialogo tipo="salida" id={detalle.salida.id} oncerrar={() => (bitacora = false)} />{/if}
