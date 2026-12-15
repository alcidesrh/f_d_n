<script lang="ts">
  /**
   * Rutas: el camino con paradas que recorre un bus. Se buscan en el servidor
   * por nombre o código, por sus puntas (origen y destino) y, salvo que se
   * pida, solo las activas. Por ruta: abrirla, crear la de regreso, duplicarla
   * y eliminarla (solo sin salidas ni esquemas; si no, se desactiva).
   */
  import { goto } from '$app/navigation'
  import { onMount, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { duracion } from '#lib/dominio/ruta/editor.ts'
  import type { Lugar, RutaFila } from '#lib/dominio/ruta/tipos.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { duplicarRuta, eliminarRuta, fetchOpcionesRutas, fetchRutas } from '#lib/ruta/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let escrito = $state('')
  let busqueda = $state('')
  let inactivas = $state(false)
  let origen = $state<number | null>(null)
  let destino = $state<number | null>(null)
  let lugares = $state.raw<Lugar[]>([])
  let rutas = $state.raw<RutaFila[] | null>(null)
  let truncado = $state(false)
  let puedeEditar = $state(false)
  let error = $state('')
  let borrando = $state<RutaFila | null>(null)
  let ocupado = $state<number | null>(null)

  const opciones = $derived(lugares.map((l) => ({ valor: String(l.id), etiqueta: l.departamento ? `${l.nombre}, ${l.departamento}` : l.nombre })))

  let espera: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    const t = escrito
    clearTimeout(espera)
    espera = setTimeout(() => (busqueda = t), 200)
  })

  let pedido = 0
  async function cargar() {
    const mio = ++pedido
    error = ''
    try {
      const r = await fetchRutas(busqueda.trim(), inactivas, origen, destino)
      if (mio !== pedido) return
      rutas = r.items
      truncado = r.truncado
      puedeEditar = r.puedeEditar
    } catch (e) {
      if (mio === pedido) error = textoDeError(e) || 'No se pudieron cargar las rutas.'
    }
  }
  $effect(() => {
    void [busqueda, inactivas, origen, destino]
    untrack(() => void cargar())
  })

  onMount(() => {
    fetchOpcionesRutas()
      .then((o) => (lugares = o.lugares))
      .catch((e) => avisos.error(textoDeError(e) || 'No se pudieron cargar los lugares.'))
    return () => clearTimeout(espera)
  })

  async function copiar(r: RutaFila, regreso: boolean) {
    ocupado = r.id
    try {
      const nueva = await duplicarRuta(r.id, regreso)
      avisos.exito(regreso ? 'Ruta de regreso creada, inactiva: revise los minutos' : 'Copia creada, inactiva')
      await goto(`/rutas/${nueva.id}`)
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo copiar la ruta.')
    } finally {
      ocupado = null
    }
  }

  async function eliminar() {
    if (!borrando) return
    const r = borrando
    ocupado = r.id
    try {
      await eliminarRuta(r.id)
      avisos.exito(`Ruta «${r.nombre}» eliminada`)
      borrando = null
      await cargar()
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo eliminar la ruta.')
    } finally {
      ocupado = null
    }
  }

  const numero = (v: string | null | string[]) => (typeof v === 'string' && v ? Number(v) : null)
</script>

{#snippet acciones(r: RutaFila)}
  <div class="flex justify-end gap-0.5">
    <a href="/rutas/{r.id}" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce" title="Abrir" aria-label="Abrir {r.nombre}"><Icono nombre="edit-outline" tam={19} /></a>
    {#if puedeEditar}
      <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={ocupado === r.id} title="Crear la ruta de regreso" aria-label="Crear la ruta de regreso de {r.nombre}" onclick={() => copiar(r, true)}><Icono nombre="swap-horiz" tam={19} /></button>
      <button type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" disabled={ocupado === r.id} title="Duplicar" aria-label="Duplicar {r.nombre}" onclick={() => copiar(r, false)}><Icono nombre="content-copy-outline" tam={19} /></button>
      <button type="button" class="grid size-9 place-items-center rounded-md text-rojo hover:bg-rojo-suave disabled:opacity-40" disabled={ocupado === r.id} title="Eliminar" aria-label="Eliminar {r.nombre}" onclick={() => (borrando = r)}><Icono nombre="delete-outline" tam={19} /></button>
    {/if}
  </div>
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="grid grid-cols-1 gap-3 @3xl:grid-cols-[minmax(0,1fr)_14rem_14rem_auto] @3xl:items-end">
    <label class="flex flex-col gap-1">
      <span class="text-sm font-medium">Buscar</span>
      <span class="relative">
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" class="{control} pl-9" placeholder="Nombre o código" bind:value={escrito} />
      </span>
    </label>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">Origen</span>
      <SelectorRelacion opciones={opciones} valor={origen ? String(origen) : null} onelegir={(v) => (origen = numero(v))} placeholder="Cualquiera" />
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">Destino</span>
      <SelectorRelacion opciones={opciones} valor={destino ? String(destino) : null} onelegir={(v) => (destino = numero(v))} placeholder="Cualquiera" />
    </div>
    <div class="flex h-10 items-center gap-3">
      <Interruptor activo={inactivas} oncambio={(v) => (inactivas = v)}>Con las inactivas</Interruptor>
      {#if puedeEditar}<Boton variante="principal" icono="add" href="/rutas/nueva" class="ml-auto">Nueva ruta</Boton>{/if}
    </div>
  </div>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !rutas}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !rutas.length}
    <div class="flex flex-col items-center gap-2 py-12 text-center">
      <Icono nombre="route-outline" tam={36} class="text-tinta-3" />
      <p class="text-sm text-tinta-3">No hay rutas con esta búsqueda.</p>
    </div>
  {:else}
    {#if truncado}<p class="text-sm text-tinta-3">Hay más rutas que coinciden: afine la búsqueda para verlas.</p>{/if}

    <ul class="flex flex-col gap-2 @4xl:hidden">
      {#each rutas as r (r.id)}
        <li class="relative overflow-hidden rounded-lg border border-linea bg-papel py-3 pr-2 pl-4">
          <span class="absolute inset-y-0 left-0 w-1 {r.activo ? 'bg-jade' : 'bg-linea-2'}" aria-hidden="true"></span>
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <a href="/rutas/{r.id}" class="font-semibold hover:underline">{r.nombre}</a>
              <p class="text-sm text-tinta-2">{r.origen ?? '?'} a {r.destino ?? '?'}</p>
              <p class="text-xs text-tinta-3">{r.paradas} paradas, {duracion(r.duracionMinutos)}{r.codigo ? `, código ${r.codigo}` : ''}</p>
            </div>
            <div class="flex flex-col items-end gap-1 text-right">
              {#if !r.activo}<span class="rounded bg-realce px-2 py-0.5 text-xs text-tinta-2">Inactiva</span>{/if}
              <span class="text-xs text-tinta-3 tabular-nums">{r.salidasFuturas} salidas próximas</span>
            </div>
          </div>
          <div class="mt-1">{@render acciones(r)}</div>
        </li>
      {/each}
    </ul>

    <div class="hidden overflow-hidden rounded-lg border border-linea bg-papel @4xl:block">
      <table class="w-full text-sm">
        <thead class="border-b border-linea text-left text-xs text-tinta-3">
          <tr>
            <th class="px-4 py-2.5 font-medium">Ruta</th>
            <th class="px-3 py-2.5 text-right font-medium">Paradas</th>
            <th class="px-3 py-2.5 font-medium">Duración</th>
            <th class="px-3 py-2.5 text-right font-medium">Km</th>
            <th class="px-3 py-2.5 text-right font-medium">Salidas próximas</th>
            <th class="px-3 py-2.5 font-medium">Código</th>
            <th class="px-3 py-2.5"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-linea">
          {#each rutas as r (r.id)}
            <tr class="hover:bg-anden {r.activo ? '' : 'text-tinta-3'}">
              <td class="px-4 py-2">
                <a href="/rutas/{r.id}" class="font-medium text-tinta hover:underline">{r.nombre}</a>
                {#if !r.activo}<span class="ml-2 rounded bg-realce px-1.5 py-0.5 text-xs text-tinta-2">Inactiva</span>{/if}
                <p class="text-xs text-tinta-3">{r.origen ?? '?'} a {r.destino ?? '?'}</p>
              </td>
              <td class="px-3 py-2 text-right tabular-nums">{r.paradas}</td>
              <td class="px-3 py-2 whitespace-nowrap">{duracion(r.duracionMinutos)}</td>
              <td class="px-3 py-2 text-right tabular-nums">{r.kilometros ?? '—'}</td>
              <td class="px-3 py-2 text-right tabular-nums">{r.salidasFuturas}</td>
              <td class="px-3 py-2 text-tinta-3">{r.codigo ?? ''}</td>
              <td class="px-2 py-1">{@render acciones(r)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

{#if borrando}
  <Confirmar titulo="¿Eliminar la ruta?" accion="Eliminar" variante="peligro" ocupado={ocupado === borrando.id} onaceptar={eliminar} oncerrar={() => (borrando = null)}>
    <p>«{borrando.nombre}» se elimina solo si no tiene salidas ni esquemas de programación. Si los tiene, desactívela en su ficha.</p>
  </Confirmar>
{/if}
