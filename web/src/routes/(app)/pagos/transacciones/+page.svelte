<script lang="ts">
  /**
   * Transacciones con tarjeta (`pago.ver`): lo que registró la pasarela para el
   * comercio de una empresa, en un rango de hasta 180 días, con la referencia
   * o el id, el correo del cliente, los últimos 4 dígitos o el monto. No se
   * guarda copia: cada búsqueda va a la pasarela. El detalle (y devolver, con
   * `pago.reembolsar`) se abre en un diálogo.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { aQuery, diasDelRango, etiquetaEstado, filtroInicial, problemaDelFiltro } from '#lib/dominio/pago/transacciones.ts'
  import type { EmpresaPagos, PaginaTransacciones, TransaccionListada } from '#lib/dominio/pago/tipos.ts'
  import { buscarTransacciones, fetchEmpresasPagos } from '#lib/pago/api.ts'
  import TransaccionDialogo from '#lib/pago/TransaccionDialogo.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { dia } from '#lib/dominio/pago/transacciones.ts'

  const hoy = dia(new Date())
  let empresas = $state<EmpresaPagos[] | null>(null)
  let simulada = $state(false)
  let errorEmpresas = $state<string | null>(null)
  let filtro = $state(filtroInicial())
  let pagina = $state.raw<PaginaTransacciones | null>(null)
  let buscando = $state(false)
  let error = $state<string | null>(null)
  /** La empresa de la última búsqueda: la del comercio de las filas que se ven. */
  let buscada = $state<number | null>(null)
  let elegida = $state<string | null>(null)
  let pedido = 0

  const problema = $derived(problemaDelFiltro(filtro))
  const rangoLargo = $derived(diasDelRango(filtro.desde, filtro.hasta) > 31)
  const paginas = $derived(pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1)

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const tarjeta = (t: TransaccionListada) => `${t.tarjeta.marca ?? ''}${t.tarjeta.ultimos4 ? ` ···· ${t.tarjeta.ultimos4}` : ''}`.trim() || '—'

  async function buscar(numero: number, silencio = false) {
    if (problema) return
    filtro.pagina = numero
    const mio = ++pedido
    buscando = true
    if (!silencio) error = null
    try {
      const p = await buscarTransacciones(aQuery(filtro))
      if (mio !== pedido) return
      pagina = p
      buscada = filtro.empresa
    } catch (e) {
      if (!silencio && mio === pedido) error = textoDeError(e)
    } finally {
      if (mio === pedido) buscando = false
    }
  }

  onMount(async () => {
    try {
      const r = await fetchEmpresasPagos()
      empresas = r.empresas
      simulada = r.simulada
      filtro = filtroInicial(r.empresas[0]?.id ?? null)
      if (r.empresas.length) await buscar(1)
    } catch (e) {
      errorEmpresas = textoDeError(e)
    }
  })
</script>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <p class="max-w-prose text-sm text-tinta-2">Lo que registró la pasarela de pago para cada empresa: cobros, anulaciones y reembolsos. Una transacción de hace unos minutos puede no aparecer todavía.</p>

  {#if errorEmpresas}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorEmpresas}</p>
  {:else if !empresas}
    <div class="h-28 animate-pulse rounded-lg bg-realce"></div>
  {:else if !empresas.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Ninguna empresa a su alcance tiene comercio en la pasarela.</p>
  {:else}
    {#if simulada}
      <p class="rounded-md bg-realce px-3 py-2 text-xs text-tinta-2">Pasarela simulada: se muestran los cobros del sistema, no los de Cybersource.</p>
    {/if}

    <form class="grid grid-cols-1 gap-3 rounded-lg border border-linea bg-papel p-4 @lg:grid-cols-2 @4xl:grid-cols-[minmax(10rem,1.3fr)_10rem_10rem_minmax(12rem,1.5fr)]"
      onsubmit={(e) => { e.preventDefault(); void buscar(1) }}>
      <Campo etiqueta="Empresa" para="tx-empresa">
        <select id="tx-empresa" class={seleccion} bind:value={filtro.empresa}>
          {#each empresas as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
        </select>
      </Campo>
      <Campo etiqueta="Desde" para="tx-desde">
        <input id="tx-desde" type="date" class={control} max={hoy} value={filtro.desde} onchange={(e) => e.currentTarget.value && (filtro.desde = e.currentTarget.value)} />
      </Campo>
      <Campo etiqueta="Hasta" para="tx-hasta">
        <input id="tx-hasta" type="date" class={control} max={hoy} min={filtro.desde} value={filtro.hasta} onchange={(e) => e.currentTarget.value && (filtro.hasta = e.currentTarget.value)} />
      </Campo>
      <Campo etiqueta="Referencia o id" para="tx-ref">
        <input id="tx-ref" class={control} bind:value={filtro.referencia} placeholder="Token de la compra o id de la transacción" autocomplete="off" />
      </Campo>
      <Campo etiqueta="Correo del cliente" para="tx-correo">
        <input id="tx-correo" type="email" inputmode="email" class={control} bind:value={filtro.correo} placeholder="Completo, como lo escribió al pagar" autocomplete="off" />
      </Campo>
      <Campo etiqueta="Tarjeta" para="tx-tarjeta" ayuda="Últimos 4 dígitos">
        <input id="tx-tarjeta" class="{control} tabular-nums" bind:value={filtro.tarjeta} maxlength="4" inputmode="numeric" placeholder="1111" autocomplete="off" />
      </Campo>
      <Campo etiqueta="Monto (Q)" para="tx-monto">
        <input id="tx-monto" type="number" min="0" step="0.01" inputmode="decimal" class="{control} tabular-nums" bind:value={filtro.monto} />
      </Campo>
      <div class="flex items-end">
        <Boton type="submit" variante="principal" icono="search" class="w-full" ocupado={buscando} disabled={!!problema}>Buscar</Boton>
      </div>
      {#if problema}
        <p class="text-xs text-rojo @lg:col-span-2 @4xl:col-span-4">{problema}</p>
      {:else if rangoLargo}
        <p class="text-xs text-tinta-3 @lg:col-span-2 @4xl:col-span-4">En un rango largo la pasarela tarda más: unos 10 segundos por página en 180 días.</p>
      {/if}
    </form>

    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
    {:else if !pagina}
      {#if buscando}<div class="h-48 animate-pulse rounded-lg bg-realce"></div>{/if}
    {:else if !pagina.items.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No hay transacciones con esos datos en ese rango.</p>
    {:else}
      <div class="flex items-center justify-between text-sm text-tinta-2">
        <span class="tabular-nums">{pagina.total} {pagina.total === 1 ? 'transacción' : 'transacciones'}</span>
        {#if buscando}<span class="text-xs text-tinta-3">Consultando la pasarela…</span>{/if}
      </div>
      <ul class="flex flex-col overflow-hidden rounded-lg border border-linea bg-papel {buscando ? 'opacity-60' : ''}">
        {#each pagina.items as t (t.id)}
          {@const e = etiquetaEstado(t.estado)}
          <li class="border-b border-linea last:border-b-0">
            <button type="button" onclick={() => (elegida = t.id)}
              class="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-realce
                @3xl:grid-cols-[8rem_9rem_7rem_10rem_minmax(0,1fr)_auto]">
              <span class="text-sm text-tinta-2 tabular-nums">{t.fecha ? fechaHora(t.fecha) : '—'}</span>
              <span class="text-right font-semibold tabular-nums @3xl:order-3 @3xl:text-right">{t.monto?.texto ?? '—'}</span>
              <span class="@3xl:order-2"><Pastilla etiqueta={e.etiqueta} severidad={e.severidad} /></span>
              <span class="text-right text-sm whitespace-nowrap text-tinta-2 @3xl:order-4 @3xl:text-left">{tarjeta(t)}</span>
              <span class="col-span-2 min-w-0 text-sm @3xl:order-5 @3xl:col-span-1">
                {#if t.compra}
                  <span class="block truncate">{t.compra.comprador ?? '—'}</span>
                  <span class="block text-xs text-tinta-3">{t.compra.tipo === 'compra' ? 'Compra' : 'Modificación'} #{t.compra.modificacion ?? t.compra.id}</span>
                {:else}
                  <span class="text-xs text-tinta-3">No es del sistema</span>
                {/if}
              </span>
              <Icono nombre="chevron-right" class="hidden text-tinta-3 @3xl:order-6 @3xl:block" />
            </button>
          </li>
        {/each}
      </ul>
      {#if paginas > 1}
        <div class="flex items-center justify-end gap-2 text-sm text-tinta-2">
          <Boton variante="quieto" tam="sm" icono="chevron-left" aria-label="Página anterior" disabled={pagina.pagina <= 1 || buscando} onclick={() => buscar(pagina!.pagina - 1)} />
          <span class="tabular-nums">Página {pagina.pagina} de {paginas}</span>
          <Boton variante="quieto" tam="sm" icono="chevron-right" aria-label="Página siguiente" disabled={pagina.pagina >= paginas || buscando} onclick={() => buscar(pagina!.pagina + 1)} />
        </div>
      {/if}
    {/if}
  {/if}
</div>

{#if elegida && buscada !== null}
  <TransaccionDialogo empresa={buscada} id={elegida} oncerrar={() => (elegida = null)} ondevuelto={() => buscar(pagina?.pagina ?? 1, true)} />
{/if}
