<script lang="ts">
  /**
   * El índice para leer: el árbol de temas y tutoriales, plegable. Se abre
   * solo el camino hasta la entrada actual; con una búsqueda (`visibles`),
   * solo lo que coincide y todo abierto.
   */
  import { SvelteSet } from 'svelte/reactivity'
  import { iconoDe } from '#lib/dominio/manual/reglas.ts'
  import type { NodoManual } from '#lib/dominio/manual/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { arbol, actual, visibles }: { arbol: NodoManual[]; actual: number | null; visibles: Set<number> | null } = $props()

  const abiertos = new SvelteSet<number>()

  /** Cada nodo con los ids de sus ancestros, en preorden. */
  const todas = $derived.by(() => {
    const filas: { nodo: NodoManual; ancestros: number[] }[] = []
    const visitar = (nodos: NodoManual[], ancestros: number[]) =>
      nodos.forEach((nodo) => {
        filas.push({ nodo, ancestros })
        visitar(nodo.hijos, [...ancestros, nodo.entrada.id])
      })
    visitar(arbol, [])
    return filas
  })

  const abierto = (id: number) => visibles !== null || abiertos.has(id)
  const filas = $derived(todas.filter((f) => (!visibles || visibles.has(f.nodo.entrada.id)) && f.ancestros.every(abierto)))

  function alternar(id: number) {
    if (!abiertos.delete(id)) abiertos.add(id)
  }

  // El camino hasta la entrada actual queda abierto (y ella, si es un tema).
  $effect(() => {
    const fila = todas.find((f) => f.nodo.entrada.id === actual)
    if (fila) [...fila.ancestros, fila.nodo.entrada.id].forEach((id) => abiertos.add(id))
  })
</script>

<nav aria-label="Índice del manual" class="flex flex-col">
  {#if visibles && !filas.length}
    <p class="px-2 py-4 text-sm text-tinta-2">Ninguna entrada coincide con la búsqueda.</p>
  {/if}
  {#each filas as f (f.nodo.entrada.id)}
    {@const e = f.nodo.entrada}
    {@const esActual = e.id === actual}
    <div class="relative flex items-center rounded-md {esActual ? 'bg-jade-suave' : 'hover:bg-realce'}" style:padding-left="{f.nodo.nivel * 0.875}rem">
      {#if f.nodo.hijos.length}
        <button type="button" class="grid size-8 shrink-0 place-items-center rounded text-tinta-3 hover:text-tinta" aria-expanded={abierto(e.id)} aria-label="{abierto(e.id) ? 'Cerrar' : 'Abrir'} {e.titulo}" onclick={() => alternar(e.id)}>
          <Icono nombre={abierto(e.id) ? 'expand-more' : 'chevron-right'} tam={18} />
        </button>
      {:else}
        <span class="size-8 shrink-0" aria-hidden="true"></span>
      {/if}
      <a href="/manual/{e.id}" class="flex min-h-9 min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 text-sm {esActual ? 'font-medium text-jade' : 'text-tinta-2 hover:text-tinta'}" aria-current={esActual ? 'page' : undefined} onclick={() => abiertos.add(e.id)}>
        <Icono nombre={iconoDe(e)} tam={18} class="shrink-0" />
        <span class="min-w-0 flex-1 truncate">{e.titulo}</span>
        {#if !e.visible}<span class="shrink-0 text-xs text-ambar">Borrador</span>{/if}
      </a>
    </div>
  {/each}
</nav>
