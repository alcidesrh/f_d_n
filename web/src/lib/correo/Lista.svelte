<script lang="ts">
  /**
   * La lista de la vista: buscar, filtros rápidos, las filas con sus acciones
   * (destacar, leído, papelera, restaurar, eliminar) y la página siguiente al
   * llegar al final. Con poco ancho, las carpetas van arriba como pestañas.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import Avatar from '#lib/chat/Avatar.svelte'
  import { etiqueta, fechaLista, hayFiltros, numeroDe, quien, SIN_FILTROS, VISTAS } from '#lib/dominio/correo/modelo.ts'
  import type { Accion, Origen, Resumen, Vista } from '#lib/dominio/correo/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { correo } from './estado.svelte.ts'

  let { activo, onabrir, onredactar, onelegir }: { activo: number | null; onabrir: (id: number) => void; onredactar: () => void; onelegir: (v: Vista) => void } = $props()

  const VACIOS: Record<Vista, { icono: string; texto: string }> = {
    entrada: { icono: 'inbox-outline', texto: 'No hay correos. Lo que te escriban llegará aquí.' },
    destacados: { icono: 'star-outline', texto: 'Destaca con la estrella lo que quieras tener a mano.' },
    enviados: { icono: 'send-outline', texto: 'Todavía no has enviado correos.' },
    borradores: { icono: 'draft-outline', texto: 'Sin borradores. Lo que empieces a escribir se guarda aquí solo.' },
    papelera: { icono: 'delete-outline', texto: 'La papelera está vacía.' },
  }
  const FILTROS: Array<{ clave: 'noLeidos' | 'adjuntos' | Origen; nombre: string; icono: string }> = [
    { clave: 'noLeidos', nombre: 'No leídos', icono: 'mark-email-unread-outline' },
    { clave: 'adjuntos', nombre: 'Con adjuntos', icono: 'attach-file' },
    { clave: 'internos', nombre: 'De la casa', icono: 'corporate-fare' },
    { clave: 'externos', nombre: 'De fuera', icono: 'public' },
  ]

  let contenedor = $state<HTMLElement | null>(null)
  let busqueda = $state(untrack(() => correo.filtros.q))
  let vaciando = $state(false)
  let confirmarVaciar = $state(false)
  const nombreVista = $derived(VISTAS.find((v) => v.vista === correo.vista)?.nombre ?? 'Correo')

  $effect(() => {
    const q = busqueda
    if (q === untrack(() => correo.filtros.q)) return
    const t = setTimeout(() => correo.filtrar({ q }), 300)
    return () => clearTimeout(t)
  })
  $effect(() => {
    void correo.vista
    untrack(() => contenedor?.scrollTo({ top: 0 }))
  })

  const encendido = (c: (typeof FILTROS)[number]['clave']) => (c === 'noLeidos' || c === 'adjuntos' ? correo.filtros[c] : correo.filtros.origen === c)
  function alternar(c: (typeof FILTROS)[number]['clave']) {
    if (c === 'noLeidos' || c === 'adjuntos') correo.filtrar({ [c]: !correo.filtros[c] })
    else correo.filtrar({ origen: correo.filtros.origen === c ? null : c })
  }

  async function accion(id: number, a: Accion) {
    try {
      await correo.aplicar([id], a)
      if (a === 'papelera') avisos.info('Enviado a la papelera.')
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }

  function limpiar() {
    busqueda = ''
    correo.filtrar({ ...SIN_FILTROS })
  }

  async function vaciar() {
    vaciando = true
    try {
      await correo.vaciarPapelera()
      confirmarVaciar = false
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      vaciando = false
    }
  }

  /** Cerca del final carga la página siguiente. */
  function alDesplazar() {
    const el = contenedor
    if (el && correo.mas && el.scrollTop + el.clientHeight > el.scrollHeight - 200) void correo.cargarMas()
  }

  const interlocutor = (c: Resumen) => (c.carpeta === 'entrada' || c.carpeta === 'papelera' ? c.de : (c.para[0] ?? null))
</script>

<section class="flex h-full min-h-0 flex-col bg-papel">
  <header class="flex flex-none flex-col gap-2.5 px-3 pt-3 pb-2.5">
    <div class="flex gap-1 overflow-x-auto @5xl/correo:hidden" role="tablist" aria-label="Carpetas">
      {#each VISTAS as v (v.vista)}
        {@const sel = correo.vista === v.vista}
        <button type="button" role="tab" aria-selected={sel} onclick={() => onelegir(v.vista)}
          class="inline-flex h-8 flex-none items-center gap-1.5 rounded-full px-3 text-sm {sel ? 'bg-tinta text-papel' : 'text-tinta-2 hover:bg-realce'}">
          {v.nombre}
          {#if v.vista === 'entrada' && correo.noLeidos}<span class="text-xs font-semibold tabular-nums {sel ? '' : 'text-jade'}">{correo.noLeidos > 99 ? '99+' : correo.noLeidos}</span>{/if}
        </button>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <label class="relative block min-w-0 flex-1">
        <span class="sr-only">Buscar correos</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" bind:value={busqueda} placeholder="Buscar en {nombreVista.toLowerCase()}" class="h-10 w-full rounded-md border border-linea bg-anden pr-3 pl-9 text-sm outline-none placeholder:text-tinta-3 focus:border-jade focus:bg-papel" />
      </label>
      <button type="button" class="grid size-10 flex-none place-items-center rounded-md bg-jade text-sobre-jade hover:opacity-90 @5xl/correo:hidden" aria-label="Redactar" title="Redactar" onclick={onredactar}>
        <Icono nombre="edit-square-outline" />
      </button>
    </div>
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtros">
      {#each FILTROS as f (f.clave)}
        {@const on = encendido(f.clave)}
        <button type="button" aria-pressed={on} onclick={() => alternar(f.clave)}
          class="inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors {on ? 'border-jade bg-jade-suave text-jade' : 'border-linea text-tinta-2 hover:bg-realce'}">
          <Icono nombre={f.icono} tam={15} />{f.nombre}
        </button>
      {/each}
    </div>
    {#if correo.vista === 'papelera' && correo.correos.length}
      <p class="flex items-center justify-between gap-2 rounded-md bg-anden px-3 py-2 text-xs text-tinta-2">
        Lo que está en la papelera se puede restaurar.
        <button type="button" class="font-semibold text-rojo hover:underline" onclick={() => (confirmarVaciar = true)}>Vaciar papelera</button>
      </p>
    {/if}
  </header>

  <div bind:this={contenedor} class="min-h-0 flex-1 overflow-y-auto border-t border-linea" onscroll={alDesplazar}>
    {#if !correo.listo}
      {#each [0, 1, 2, 3, 4, 5] as i (i)}
        <div class="flex items-start gap-3 border-b border-linea px-3 py-3" aria-hidden="true">
          <span class="size-10 flex-none animate-pulse rounded-full bg-linea"></span>
          <span class="flex flex-1 flex-col gap-1.5 pt-0.5"><span class="h-3 w-1/2 animate-pulse rounded bg-linea"></span><span class="h-3 w-4/5 animate-pulse rounded bg-linea"></span><span class="h-3 w-3/5 animate-pulse rounded bg-linea"></span></span>
        </div>
      {/each}
    {:else}
      <ul>
        {#each correo.correos as c (c.id)}
          {@const sel = c.id === activo}
          {@const otro = interlocutor(c)}
          <li class="group relative border-b border-linea">
            {#if !c.leido}<span class="absolute inset-y-0 left-0 w-1 bg-jade"></span>{/if}
            <button type="button" class="flex w-full items-start gap-3 px-3 py-3 pr-12 text-left {sel ? 'bg-jade-suave' : 'hover:bg-realce'}" aria-current={sel ? 'true' : undefined} onclick={() => onabrir(c.id)}>
              <Avatar id={numeroDe(otro?.direccion ?? '')} nombre={otro ? etiqueta(otro) : '?'} />
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline gap-2">
                  <span class="min-w-0 flex-1 truncate text-sm {c.leido ? 'font-medium text-tinta-2' : 'font-bold'}">
                    {#if c.carpeta === 'borradores'}<span class="mr-1 text-rojo">Borrador</span>{/if}{quien(c)}
                  </span>
                  <span class="flex-none text-xs tabular-nums {c.leido ? 'text-tinta-3' : 'font-semibold text-jade'}">{fechaLista(c.fecha)}</span>
                </span>
                <span class="mt-0.5 flex items-center gap-1.5">
                  <span class="min-w-0 flex-1 truncate text-sm {c.leido ? 'text-tinta-2' : 'font-semibold'}">{c.asunto || '(sin asunto)'}</span>
                  {#if c.conAdjuntos}<span title="Con adjuntos"><Icono nombre="attach-file" tam={16} class="text-tinta-3" /></span>{/if}
                  {#if c.externo && c.carpeta !== 'borradores'}<span class="rounded bg-ambar-suave px-1.5 text-xs text-ambar" title={c.carpeta === 'enviados' ? 'Va también fuera de la empresa' : 'De fuera de la empresa'}>Externo</span>{/if}
                  {#if c.envio === 'pendiente'}<span title="Saliendo"><Icono nombre="schedule-send-outline" tam={16} class="text-tinta-3" /></span>{/if}
                  {#if c.envio === 'fallido'}<span title="No se pudo entregar fuera"><Icono nombre="error" tam={16} class="text-rojo" /></span>{/if}
                </span>
                <span class="mt-0.5 block truncate text-xs text-tinta-3">{c.extracto || ' '}</span>
              </span>
            </button>
            <span class="absolute top-2 right-2 flex flex-col items-center gap-0.5">
              {#if c.carpeta !== 'borradores' && c.carpeta !== 'papelera'}
                <button type="button" class="grid size-8 place-items-center rounded-md hover:bg-linea {c.destacado ? 'text-ambar' : 'text-tinta-3'}" aria-label={c.destacado ? 'Quitar de destacados' : 'Destacar'} aria-pressed={c.destacado}
                  onclick={() => accion(c.id, c.destacado ? 'quitarDestacado' : 'destacar')}><Icono nombre={c.destacado ? 'star' : 'star-outline'} tam={19} /></button>
              {/if}
              <span class="flex flex-col gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden">
                {#if c.carpeta === 'entrada'}
                  <button type="button" class="grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-linea hover:text-tinta" aria-label={c.leido ? 'Marcar como no leído' : 'Marcar como leído'} title={c.leido ? 'Marcar como no leído' : 'Marcar como leído'}
                    onclick={() => accion(c.id, c.leido ? 'noLeido' : 'leido')}><Icono nombre={c.leido ? 'mark-email-unread-outline' : 'drafts-outline'} tam={18} /></button>
                {/if}
                {#if c.carpeta === 'papelera'}
                  <button type="button" class="grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-linea hover:text-tinta" aria-label="Restaurar" title="Restaurar" onclick={() => accion(c.id, 'restaurar')}><Icono nombre="restore-from-trash-outline" tam={18} /></button>
                {/if}
                <button type="button" class="grid size-8 place-items-center rounded-md text-tinta-3 hover:bg-linea hover:text-rojo"
                  aria-label={c.carpeta === 'papelera' ? 'Eliminar para siempre' : c.carpeta === 'borradores' ? 'Descartar borrador' : 'A la papelera'}
                  title={c.carpeta === 'papelera' ? 'Eliminar para siempre' : c.carpeta === 'borradores' ? 'Descartar' : 'A la papelera'}
                  onclick={() => accion(c.id, c.carpeta === 'papelera' ? 'eliminar' : 'papelera')}><Icono nombre={c.carpeta === 'papelera' ? 'delete-forever-outline' : 'delete-outline'} tam={18} /></button>
              </span>
            </span>
          </li>
        {/each}
      </ul>
      {#if !correo.correos.length}
        <div class="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-tinta-2">
          <Icono nombre={hayFiltros(correo.filtros) ? 'search-off' : VACIOS[correo.vista].icono} tam={36} class="text-tinta-3" />
          <p class="max-w-64">{hayFiltros(correo.filtros) ? 'Nada coincide con la búsqueda o los filtros.' : VACIOS[correo.vista].texto}</p>
          {#if hayFiltros(correo.filtros)}<button type="button" class="font-semibold text-jade hover:underline" onclick={limpiar}>Quitar los filtros</button>{/if}
        </div>
      {:else if correo.mas}
        <button type="button" class="block w-full py-3 text-sm text-tinta-2 hover:bg-realce disabled:opacity-60" disabled={correo.cargando} onclick={() => correo.cargarMas()}>{correo.cargando ? 'Cargando…' : 'Ver más'}</button>
      {/if}
    {/if}
  </div>
</section>

{#if confirmarVaciar}
  <Confirmar titulo="Vaciar la papelera" accion="Vaciar" variante="peligro" ocupado={vaciando} onaceptar={vaciar} oncerrar={() => (confirmarVaciar = false)}>
    <p>Los correos de la papelera se eliminan para siempre.</p>
  </Confirmar>
{/if}
