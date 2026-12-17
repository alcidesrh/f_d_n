<script lang="ts">
  /**
   * Saldos de agencia: de cada agencia, el saldo disponible, lo depositado y
   * bonificado (lo acreditado) y lo que espera acreditación. Un usuario de
   * agencia ve solo la suya. Cada agencia abre sus movimientos.
   */
  import { HttpError } from '#lib/api/http.ts'
  import MovimientosDialogo from '#lib/agencia/MovimientosDialogo.svelte'
  import { fetchSaldosAgencias } from '#lib/agencia/api.ts'
  import { quetzales } from '#lib/dominio/agencia/depositos.ts'
  import type { SaldoAgenciaFila } from '#lib/dominio/agencia/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let filas = $state.raw<SaldoAgenciaFila[]>([])
  let cargando = $state(true)
  let error = $state('')
  let busqueda = $state('')
  let soloActivas = $state(true)
  let detalle = $state.raw<SaldoAgenciaFila | null>(null)

  const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const visibles = $derived.by(() => {
    const q = sinAcentos(busqueda.trim())
    return filas.filter((a) => (!soloActivas || a.activo || filas.length === 1) && (!q || sinAcentos(a.nombre).includes(q)))
  })
  const bloqueadas = $derived(filas.filter((a) => !a.activo).length)

  /** Total por moneda: hay agencias en dólares. */
  function suma(campo: 'saldo' | 'totalDepositado' | 'importePendiente'): string[] {
    const porMoneda = new Map<string, number>()
    for (const a of visibles) porMoneda.set(a[campo].moneda, (porMoneda.get(a[campo].moneda) ?? 0) + a[campo].centavos)
    const r = [...porMoneda].map(([moneda, centavos]) => quetzales(centavos, moneda))
    return r.length ? r : [quetzales(0)]
  }

  function cargar() {
    cargando = true
    error = ''
    fetchSaldosAgencias().then(
      (r) => ((filas = r), (cargando = false)),
      (e) => ((error = e instanceof HttpError && e.status === 403 ? 'Tu usuario no puede consultar saldos de agencia.' : 'No se pudieron cargar los saldos.'), (cargando = false)),
    )
  }
  $effect(cargar)
</script>

<svelte:head><title>Saldos de agencia · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Saldos de agencia</h1>
      <p class="text-sm text-tinta-2">Lo que cada agencia tiene para vender. Toca una para ver sus movimientos.</p>
    </div>
    <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={cargar}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
  </header>

  {#if filas.length > 1}
    <section class="flex flex-wrap items-end gap-x-10 gap-y-3 rounded-lg bg-asfalto px-5 py-4 text-sobre-asfalto" aria-label="Totales">
      <p><span class="letrero block text-4xl font-bold tabular-nums">{visibles.length}</span><span class="text-sm text-sobre-asfalto/70">{visibles.length === 1 ? 'agencia' : 'agencias'}</span></p>
      <p><span class="letrero block text-4xl font-bold text-jade-asfalto tabular-nums">{#each suma('saldo') as t, i (i)}<span class="block">{t}</span>{/each}</span><span class="text-sm text-sobre-asfalto/70">disponible</span></p>
      <p><span class="letrero block text-2xl font-bold tabular-nums">{#each suma('totalDepositado') as t, i (i)}<span class="block">{t}</span>{/each}</span><span class="text-sm text-sobre-asfalto/70">depositado</span></p>
      <p><span class="letrero block text-2xl font-bold text-ambar-asfalto tabular-nums">{#each suma('importePendiente') as t, i (i)}<span class="block">{t}</span>{/each}</span><span class="text-sm text-sobre-asfalto/70">por acreditar</span></p>
    </section>

    <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
      <label class="relative w-full @xl:max-w-sm">
        <span class="sr-only">Buscar agencia</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input class="{control} pl-9" placeholder="Nombre de la agencia" bind:value={busqueda} />
      </label>
      {#if bloqueadas}<Interruptor activo={!soloActivas} oncambio={(v) => (soloActivas = !v)}>Ver las bloqueadas ({bloqueadas})</Interruptor>{/if}
    </div>
  {/if}

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if cargando && !filas.length}
    <div class="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-3">{#each { length: 6 } as _, i (i)}<div class="h-40 animate-pulse rounded-lg bg-realce"></div>{/each}</div>
  {:else if !error && !visibles.length}
    <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-14 text-tinta-2">
      <Icono nombre="storefront-outline" tam={32} class="text-tinta-3" />
      <p class="text-sm">{filas.length ? 'Ninguna agencia coincide.' : 'No hay agencias.'}</p>
    </div>
  {:else}
    <ul class="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-3">
      {#each visibles as a (a.id)}
        <li>
          <button type="button" class="flex h-full w-full flex-col gap-3 rounded-lg border border-linea bg-papel p-4 text-left transition-colors hover:border-linea-2 hover:bg-realce/50 {a.activo ? '' : 'opacity-60'}" onclick={() => (detalle = a)}>
            <span class="flex items-start justify-between gap-2">
              <span class="min-w-0 font-semibold">{a.nombre}</span>
              {#if !a.activo}<span class="shrink-0 rounded-full bg-realce px-2 py-0.5 text-xs font-semibold text-tinta-2">Bloqueada</span>{/if}
            </span>
            <span class="letrero text-3xl font-bold tabular-nums {a.saldo.centavos <= 0 ? 'text-rojo' : ''}">{a.saldo.texto}</span>
            <span class="mt-auto grid grid-cols-2 gap-3 border-t border-linea pt-3 text-sm">
              <span><span class="block text-xs text-tinta-3">Depositado</span><span class="tabular-nums">{a.totalDepositado.texto}</span></span>
              <span><span class="block text-xs text-tinta-3">Bono{a.porcentajeBonificacion ? ` del ${a.porcentajeBonificacion} %` : ''}</span><span class="tabular-nums">{a.totalBonificado.texto}</span></span>
              {#if a.pendientes}
                <span class="col-span-2 flex items-baseline justify-between rounded-md bg-ambar-suave px-2.5 py-1.5 text-ambar">
                  <span>{a.pendientes} {a.pendientes === 1 ? 'depósito' : 'depósitos'} por acreditar</span>
                  <span class="font-semibold tabular-nums">{a.importePendiente.texto}</span>
                </span>
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if detalle}
  <MovimientosDialogo agencia={detalle} pendientes={detalle.pendientes} oncerrar={() => (detalle = null)} />
{/if}
