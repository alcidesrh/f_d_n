<script lang="ts" generics="T extends { id: number; nombre: string; detalle?: string }">
  /**
   * Elegir varios de una lista larga: lo elegido como fichas arriba y un
   * buscador que filtra el resto (muestra pocos a la vez, para listas de
   * cientos de usuarios).
   */
  import { coincide } from '#lib/dominio/chat/modelo.ts'
  import Icono from './Icono.svelte'

  let {
    id,
    opciones,
    valor,
    oncambio,
    placeholder = 'Buscar…',
    vacio = 'No hay nada para elegir',
    maximo = 8,
    deshabilitado = false,
  }: { id: string; opciones: T[]; valor: number[]; oncambio: (v: number[]) => void; placeholder?: string; vacio?: string; maximo?: number; deshabilitado?: boolean } = $props()

  let texto = $state('')
  let abierto = $state(false)

  const elegidos = $derived(opciones.filter((o) => valor.includes(o.id)))
  const candidatos = $derived(opciones.filter((o) => !valor.includes(o.id) && coincide(`${o.nombre} ${o.detalle ?? ''}`, texto)))

  function poner(o: T) {
    oncambio([...valor, o.id])
    texto = ''
  }
  const quitar = (o: T) => oncambio(valor.filter((v) => v !== o.id))

  function teclas(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      const primero = candidatos[0]
      if (texto && primero) poner(primero)
    } else if (e.key === 'Backspace' && !texto && elegidos.length) {
      quitar(elegidos[elegidos.length - 1]!)
    } else if (e.key === 'Escape') {
      abierto = false
    }
  }
</script>

<div class="relative" onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (abierto = false)}>
  <div class="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-linea-2 bg-papel px-2 py-1.5 focus-within:border-jade focus-within:ring-3 focus-within:ring-jade/20 {deshabilitado ? 'bg-realce' : ''}">
    {#each elegidos as o (o.id)}
      <span class="inline-flex max-w-full items-center gap-1 rounded bg-realce py-0.5 pr-1 pl-2 text-sm">
        <span class="truncate">{o.nombre}</span>
        <button type="button" class="rounded p-0.5 text-tinta-3 hover:text-rojo" aria-label="Quitar {o.nombre}" disabled={deshabilitado} onclick={() => quitar(o)}><Icono nombre="close" tam={14} /></button>
      </span>
    {/each}
    <input
      {id}
      class="h-7 min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-tinta-3"
      placeholder={opciones.length ? placeholder : vacio}
      disabled={deshabilitado || !opciones.length}
      autocomplete="off"
      role="combobox"
      aria-expanded={abierto}
      aria-controls="{id}-lista"
      bind:value={texto}
      onfocus={() => (abierto = true)}
      oninput={() => (abierto = true)}
      onkeydown={teclas}
    />
  </div>
  {#if abierto && candidatos.length}
    <ul id="{id}-lista" class="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-md border border-linea bg-papel py-1 shadow-lg" role="listbox">
      {#each candidatos.slice(0, maximo) as o (o.id)}
        <li>
          <button type="button" role="option" aria-selected="false" class="flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-sm hover:bg-realce focus:bg-realce focus:outline-none" onclick={() => poner(o)}>
            <span class="truncate">{o.nombre}</span>
            {#if o.detalle}<span class="shrink-0 text-xs text-tinta-3">{o.detalle}</span>{/if}
          </button>
        </li>
      {/each}
      {#if candidatos.length > maximo}
        <li class="px-3 py-1.5 text-xs text-tinta-3">Y {candidatos.length - maximo} más: escribe para afinar.</li>
      {/if}
    </ul>
  {/if}
</div>
