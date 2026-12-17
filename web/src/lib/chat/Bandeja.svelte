<script lang="ts">
  /**
   * La bandeja: conversaciones con lo fijado primero y luego quien está en
   * línea, cada una con su último mensaje, la hora y lo sin leer. La búsqueda
   * filtra conversaciones y, abajo, ofrece personas sin conversación todavía.
   */
  import { fechaBandeja, coincide } from '#lib/dominio/chat/modelo.ts'
  import type { Canal } from '#lib/dominio/chat/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Avatar from './Avatar.svelte'
  import { chat } from './estado.svelte.ts'

  let { actual, onabrir, onpersona, onnueva }: { actual: number | null; onabrir: (id: number) => void; onpersona: (usuario: number) => void; onnueva: () => void } = $props()

  let buscar = $state('')

  const visibles = $derived(chat.bandeja.filter((c) => coincide(`${c.nombre} ${c.contacto?.lugar ?? ''}`, buscar)))
  const conDirecto = $derived(new Set(chat.canales.flatMap((c) => (c.tipo === 'directo' && c.contacto ? [c.contacto.id] : []))))
  const personas = $derived(buscar.trim() && chat.contactosOrdenados ? chat.contactosOrdenados.filter((p) => !conDirecto.has(p.id) && coincide(`${p.nombre} ${p.lugar ?? ''}`, buscar)).slice(0, 8) : [])

  $effect(() => {
    if (buscar.trim()) void chat.cargarContactos().catch(() => undefined)
  })

  const fijado = (c: Canal) => (c.tipo === 'grupo' ? c.fijado : !!c.contacto && chat.fijados.includes(c.contacto.id))
  function extracto(c: Canal) {
    if (!c.ultimo) return c.tipo === 'grupo' ? `${c.miembros.length} miembros` : 'Sin mensajes'
    const propio = c.ultimo.autor !== null && c.ultimo.autor === chat.yo?.id
    const autor = c.tipo === 'grupo' && c.ultimo.autor && !propio ? c.miembros.find((m) => m.id === c.ultimo!.autor)?.nombre.split(' ')[0] : null
    return `${propio ? 'Tú: ' : autor ? `${autor}: ` : ''}${c.ultimo.extracto}`
  }
</script>

<div class="flex h-full min-h-0 flex-col bg-papel">
  <div class="flex flex-none items-center gap-2 px-4 pt-4 pb-3">
    <h1 class="letrero min-w-0 flex-1 text-3xl font-bold">Mensajes</h1>
    {#if !chat.enVivo && chat.listo}
      <span class="flex items-center gap-1 text-xs text-tinta-3" title="Sin conexión en vivo: se revisa cada 30 segundos"><Icono nombre="cloud-off-outline" tam={16} />Sin conexión en vivo</span>
    {/if}
    <button class="grid size-10 place-items-center rounded-md bg-jade text-sobre-jade hover:opacity-90" aria-label="Nueva conversación" title="Nueva conversación" onclick={onnueva}>
      <Icono nombre="edit-square-outline" />
    </button>
  </div>
  <div class="flex-none px-4 pb-2">
    <label class="relative block">
      <span class="sr-only">Buscar conversaciones o personas</span>
      <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
      <input type="search" bind:value={buscar} placeholder="Buscar" class="h-10 w-full rounded-md border border-linea bg-anden pr-3 pl-9 text-sm outline-none placeholder:text-tinta-3 focus:border-jade focus:bg-papel" />
    </label>
  </div>

  <nav class="min-h-0 flex-1 overflow-y-auto px-2 pb-4" aria-label="Conversaciones">
    {#if !chat.listo}
      {#each [0, 1, 2, 3, 4] as i (i)}
        <div class="flex items-center gap-3 px-2 py-2.5" aria-hidden="true">
          <span class="size-10 animate-pulse rounded-full bg-linea"></span>
          <span class="flex flex-1 flex-col gap-1.5"><span class="h-3 w-1/2 animate-pulse rounded bg-linea"></span><span class="h-3 w-3/4 animate-pulse rounded bg-linea"></span></span>
        </div>
      {/each}
    {:else}
      <ul class="flex flex-col">
        {#each visibles as c (c.id)}
          {@const sel = c.id === actual}
          <li>
            <button
              type="button"
              class="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left {sel ? 'bg-jade-suave' : 'hover:bg-realce'}"
              aria-current={sel ? 'true' : undefined}
              onclick={() => onabrir(c.id)}>
              <Avatar id={c.id} nombre={c.nombre} grupo={c.tipo === 'grupo'} sistema={c.tipo === 'sistema'} foto={c.foto ?? c.contacto?.foto} enLinea={c.contacto ? chat.estaEnLinea(c.contacto.id) : null} />
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline gap-2">
                  <span class="min-w-0 flex-1 truncate {c.noLeidos ? 'font-bold' : 'font-semibold'}">{c.nombre}</span>
                  {#if c.ultimo}<span class="flex-none text-xs tabular-nums {c.noLeidos ? 'font-semibold text-jade' : 'text-tinta-3'}">{fechaBandeja(c.ultimo.fecha)}</span>{/if}
                </span>
                <span class="flex items-center gap-2">
                  <span class="min-w-0 flex-1 truncate text-sm {c.noLeidos ? 'text-tinta' : 'text-tinta-3'}">{extracto(c)}</span>
                  {#if fijado(c)}<Icono nombre="keep" tam={15} class="flex-none text-tinta-3" />{/if}
                  {#if c.noLeidos}<span class="grid h-5 min-w-5 flex-none place-items-center rounded-full bg-jade px-1.5 text-xs font-bold text-sobre-jade tabular-nums">{c.noLeidos > 99 ? '99+' : c.noLeidos}</span>{/if}
                </span>
              </span>
            </button>
          </li>
        {:else}
          <li class="px-3 py-6 text-center text-sm text-tinta-3">
            {#if buscar}Ninguna conversación coincide.{:else}
              Todavía no tienes conversaciones.
              <button class="mt-2 block w-full font-semibold text-jade hover:underline" onclick={onnueva}>Empezar una</button>
            {/if}
          </li>
        {/each}
      </ul>

      {#if personas.length}
        <p class="px-2 pt-4 pb-1 text-xs font-medium text-tinta-3">Personas</p>
        <ul class="flex flex-col">
          {#each personas as p (p.id)}
            <li>
              <button type="button" class="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-realce" onclick={() => onpersona(p.id)}>
                <Avatar id={p.id} nombre={p.nombre} foto={p.foto} enLinea={chat.estaEnLinea(p.id)} />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{p.nombre}</span>
                  {#if p.lugar}<span class="block truncate text-sm text-tinta-3">{p.lugar}</span>{/if}
                </span>
                <Icono nombre="chat-add-on-outline" tam={18} class="text-tinta-3" />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </nav>
</div>
