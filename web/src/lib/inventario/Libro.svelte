<script lang="ts">
  /**
   * El libro de un almacén: cada entrada, salida, envío, recepción y conteo, lo
   * más nuevo primero, con el saldo que dejó, quién y por qué. No se edita: un
   * error se corrige con otro movimiento.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cantidad, conSigno, fecha, quetzales } from '#lib/dominio/inventario/reglas.ts'
  import type { ArticuloBreve, PaginaMovimientos, TipoMovimiento } from '#lib/dominio/inventario/tipos.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import { fetchMovimientos } from './api.ts'

  let { almacen, articulos, version }: { almacen: number; articulos: ArticuloBreve[]; version: number } = $props()

  const TONO: Record<TipoMovimiento, string> = {
    entrada: 'bg-jade-suave text-jade',
    recepcion: 'bg-jade-suave text-jade',
    salida: 'bg-realce text-tinta-2',
    envio: 'bg-realce text-tinta',
    ajuste: 'bg-ambar-suave text-ambar',
  }

  let articulo = $state<number | null>(null)
  let pagina = $state.raw<PaginaMovimientos | null>(null)
  let cargando = $state(false)
  let error = $state('')
  const opciones = $derived(articulos.map((a) => ({ valor: String(a.id), etiqueta: a.nombre })))
  const paginas = $derived(pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1)

  let pedido = 0
  async function cargar(n = 1) {
    const mio = ++pedido
    cargando = true
    error = ''
    try {
      const p = await fetchMovimientos(almacen, articulo, n)
      if (mio === pedido) pagina = p
    } catch (e) {
      if (mio === pedido) error = textoDeError(e)
    } finally {
      if (mio === pedido) cargando = false
    }
  }

  $effect(() => {
    void [almacen, articulo]
    untrack(() => {
      pagina = null
      void cargar()
    })
  })
  // Tras registrar algo, la misma página otra vez.
  let vista = untrack(() => version)
  $effect(() => {
    if (version === vista) return
    vista = version
    untrack(() => void cargar(pagina?.pagina ?? 1))
  })
</script>

<div class="flex flex-col gap-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="w-full sm:w-80">
      <SelectorRelacion {opciones} valor={articulo === null ? null : String(articulo)} onelegir={(v) => (articulo = typeof v === 'string' && v ? Number(v) : null)} placeholder="Todos los artículos" />
    </div>
    <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar el libro" title="Actualizar" onclick={() => cargar(pagina?.pagina ?? 1)} />
  </div>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !pagina}
    <div class="h-40 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if pagina.filas.length === 0}
    <p class="py-6 text-center text-sm text-tinta-2">Todavía no hay movimientos.</p>
  {:else}
    <ol class="flex flex-col divide-y divide-linea rounded-lg border border-linea bg-papel">
      {#each pagina.filas as m (m.id)}
        <li class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 @3xl:grid-cols-[9.5rem_minmax(0,1fr)_7rem_6rem_7rem]">
          <p class="text-sm text-tinta-2 tabular-nums">{fecha(m.creadoEn)}</p>
          <div class="col-span-2 row-start-2 flex min-w-0 flex-col gap-0.5 @3xl:col-span-1 @3xl:row-start-auto">
            <p class="flex flex-wrap items-center gap-2">
              <span class="rounded-full px-2 py-0.5 text-xs font-medium {TONO[m.tipo]}">{m.etiqueta}</span>
              <span class="font-medium">{m.articulo.nombre}</span>
            </p>
            <p class="text-xs text-tinta-2">
              {#if m.destino}Hacia {m.destino.nombre}, {m.recibidoEn ? `recibido el ${fecha(m.recibidoEn)}` : 'en camino'}. {/if}
              {#if m.origen}Desde {m.origen.nombre}. {/if}
              {#if m.documento}Documento {m.documento}. {/if}
              {m.usuario?.nombre ?? 'Sistema'}
            </p>
            {#if m.motivo}<p class="text-xs text-tinta-3">{m.motivo}</p>{/if}
            {#if m.afectacion}<a href="/afectaciones?vista=todas&id={m.afectacion.id}" class="text-xs font-medium text-jade hover:underline">Ver la afectación</a>{/if}
          </div>
          <p class="col-start-2 row-start-1 text-right text-sm font-semibold tabular-nums @3xl:col-start-auto @3xl:row-start-auto">{conSigno(m.cantidad)} {m.articulo.unidad}</p>
          <p class="text-sm text-tinta-2 tabular-nums @3xl:text-right">Saldo {cantidad(m.saldo)}</p>
          <p class="text-right text-sm text-tinta-3 tabular-nums">{quetzales(m.costoUnitario, true)} c/u</p>
        </li>
      {/each}
    </ol>
    {#if paginas > 1}
      <div class="flex items-center justify-end gap-2 text-sm text-tinta-2">
        <Boton variante="quieto" tam="sm" icono="chevron-left" aria-label="Página anterior" disabled={pagina.pagina <= 1 || cargando} onclick={() => cargar(pagina!.pagina - 1)} />
        <span class="tabular-nums">Página {pagina.pagina} de {paginas}</span>
        <Boton variante="quieto" tam="sm" icono="chevron-right" aria-label="Página siguiente" disabled={pagina.pagina >= paginas || cargando} onclick={() => cargar(pagina!.pagina + 1)} />
      </div>
    {/if}
  {/if}
</div>
