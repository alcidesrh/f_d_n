<script lang="ts">
  /**
   * Editor de un árbol como esquema con sangría (`lib/dominio/esquema/outline.ts`):
   * cada fila es un nodo corrido a la derecha según su nivel. Arrastrar el
   * tirador mueve el nodo con lo que cuelga de él; la altura elige el lugar y
   * el desplazamiento a los lados, el nivel. Con el teclado, sobre el
   * tirador: ↑ ↓ mueven y ← → cambian el nivel; los botones de la fila hacen
   * lo mismo. Con `quitable`, soltar fuera del árbol (o la ×) quita el nodo y
   * sus hijos suben un nivel. `esHoja` marca los nodos que no llevan nada dentro.
   */
  import type { Snippet } from 'svelte'
  import { clampDepth, depthRange, liftRow, moveBlock, placeBlock, takeBlock, type IsLeaf, type OutlineRow } from '#lib/dominio/esquema/outline.ts'
  import Icono from './Icono.svelte'

  let {
    filas,
    oncambio,
    fila,
    nombre = (id: number) => `elemento ${id}`,
    esHoja,
    quitable = false,
    etiquetaQuitar = 'Quitar',
    vacio = 'Todavía no hay nada aquí.',
    class: clase = '',
  }: {
    filas: OutlineRow[]
    oncambio: (filas: OutlineRow[]) => void
    fila: Snippet<[{ id: number; depth: number }]>
    /** Para las etiquetas de los botones («Mover Ventas»). */
    nombre?: (id: number) => string
    esHoja?: IsLeaf
    quitable?: boolean
    etiquetaQuitar?: string
    vacio?: string
    class?: string
  } = $props()

  /** Alto de fila (con el hueco), sangría por nivel y margen para soltar sin quitar, en px. */
  const ALTO = 52
  const HUECO = 6
  const SANGRIA = 28
  const MARGEN = 24

  let raiz = $state<HTMLElement | null>(null)
  let arrastre = $state<{
    desde: number
    bloque: OutlineRow[]
    resto: OutlineRow[]
    x0: number
    y0: number
    dx: number
    dy: number
    destino: { index: number; depth: number }
    fuera: boolean
  } | null>(null)

  const firma = (f: readonly OutlineRow[]) => f.map((r) => `${r.id}:${r.depth}`).join('|')
  const enBloque = $derived(new Set(arrastre?.bloque.map((r) => r.key) ?? []))

  /** Dónde va cada fila que no se arrastra: con un arrastre, el resto deja el hueco del destino. */
  const lugares = $derived.by(() => {
    const m = new Map<string, { x: number; y: number }>()
    if (!arrastre) {
      filas.forEach((f, i) => m.set(f.key, { x: f.depth * SANGRIA, y: i * ALTO }))
      return m
    }
    const { resto, bloque, destino, fuera } = arrastre
    resto.forEach((f, i) => m.set(f.key, { x: f.depth * SANGRIA, y: (!fuera && i >= destino.index ? i + bloque.length : i) * ALTO }))
    return m
  })

  function lugarArrastrado(f: OutlineRow) {
    const a = arrastre!
    const k = a.bloque.indexOf(f)
    const base = a.bloque[0]!.depth
    return { x: Math.max(0, base * SANGRIA + a.dx + (f.depth - base) * SANGRIA), y: (a.desde + k) * ALTO + a.dy }
  }

  function dentro(x: number, y: number): boolean {
    const r = raiz?.getBoundingClientRect()
    if (!r) return true
    return x >= r.left - MARGEN && x <= r.right + MARGEN && y >= r.top - MARGEN && y <= r.bottom + MARGEN
  }

  function alPresionar(e: PointerEvent, i: number) {
    if (e.button !== 0) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const { rest, block } = takeBlock(filas, i)
    arrastre = { desde: i, bloque: block, resto: rest, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, destino: { index: i, depth: block[0]!.depth }, fuera: false }
  }

  function alMover(e: PointerEvent) {
    const a = arrastre
    if (!a) return
    const dx = e.clientX - a.x0
    const dy = e.clientY - a.y0
    const index = Math.min(Math.max(Math.round((a.desde * ALTO + dy) / ALTO), 0), a.resto.length)
    const depth = clampDepth(a.resto, index, a.bloque[0]!.depth + dx / SANGRIA, esHoja)
    arrastre = { ...a, dx, dy, destino: { index, depth }, fuera: quitable && !dentro(e.clientX, e.clientY) }
  }

  function alSoltar() {
    const a = arrastre
    arrastre = null
    if (!a || (a.dx === 0 && a.dy === 0)) return
    const nuevas = a.fuera ? a.resto : placeBlock(a.resto, a.bloque, a.destino.index, a.destino.depth, esHoja)
    if (firma(nuevas) !== firma(filas)) oncambio(nuevas)
  }

  /** Cambia el nivel del nodo `i` en `delta`, si el árbol lo admite. */
  function nivel(i: number, delta: number) {
    const { rest } = takeBlock(filas, i)
    const depth = clampDepth(rest, i, filas[i]!.depth + delta, esHoja)
    if (depth !== filas[i]!.depth) oncambio(moveBlock(filas, i, i, depth, esHoja))
  }

  /** Sube o baja el nodo `i` (con lo que cuelga de él) una fila. */
  function mover(i: number, delta: number) {
    const { rest } = takeBlock(filas, i)
    const a = i + delta
    if (a < 0 || a > rest.length) return
    const nuevas = moveBlock(filas, i, a, filas[i]!.depth, esHoja)
    if (firma(nuevas) !== firma(filas)) oncambio(nuevas)
  }

  const puedeSangrar = (i: number) => depthRange(takeBlock(filas, i).rest, i, esHoja).max > filas[i]!.depth

  function alTecla(e: KeyboardEvent, i: number) {
    const accion = { ArrowUp: () => mover(i, -1), ArrowDown: () => mover(i, 1), ArrowLeft: () => nivel(i, -1), ArrowRight: () => nivel(i, 1) }[e.key]
    if (!accion) return
    e.preventDefault()
    accion()
  }

  const boton = 'grid size-8 place-items-center rounded text-tinta-3 hover:bg-realce hover:text-tinta disabled:pointer-events-none disabled:opacity-30'
</script>

<div
  bind:this={raiz}
  class="relative rounded-lg transition-colors {arrastre?.fuera ? 'bg-rojo-suave/40' : ''} {clase}"
  style:height="{Math.max(filas.length, 1) * ALTO}px">
  {#if !filas.length}
    <p class="grid h-full place-items-center rounded-lg border border-dashed border-linea-2 text-sm text-tinta-2">{vacio}</p>
  {/if}

  {#if arrastre && !arrastre.fuera}
    <div
      class="pointer-events-none absolute right-0 rounded-md border-2 border-dashed border-jade/50 bg-jade-suave/50 transition-[top,left] duration-150"
      style:top="{arrastre.destino.index * ALTO}px"
      style:left="{arrastre.destino.depth * SANGRIA}px"
      style:height="{arrastre.bloque.length * ALTO - HUECO}px"></div>
  {/if}

  {#each filas as f, i (f.key)}
    {@const arrastrada = enBloque.has(f.key)}
    {@const lugar = arrastrada ? lugarArrastrado(f) : (lugares.get(f.key) ?? { x: 0, y: 0 })}
    <div
      class="group absolute right-0 flex items-center gap-1 rounded-md border bg-papel pr-1 {arrastrada ? 'z-10 border-tinta-3 shadow-lg' : 'border-linea transition-[top,left] duration-200 ease-out'} {arrastrada && arrastre?.fuera ? 'opacity-50' : ''}"
      style:top="{lugar.y}px"
      style:left="{lugar.x}px"
      style:height="{ALTO - HUECO}px">
      <button
        type="button"
        class="grid h-full w-8 shrink-0 cursor-grab touch-none place-items-center rounded-l-md text-tinta-3 hover:text-tinta active:cursor-grabbing"
        aria-label="Mover {nombre(f.id)}: flechas arriba y abajo para mover, a los lados para cambiar el nivel"
        onpointerdown={(e) => alPresionar(e, i)}
        onpointermove={alMover}
        onpointerup={alSoltar}
        onpointercancel={() => (arrastre = null)}
        onkeydown={(e) => alTecla(e, i)}>
        <Icono nombre="drag-indicator" tam={18} />
      </button>
      <div class="flex min-w-0 flex-1 items-center gap-2">{@render fila({ id: f.id, depth: f.depth })}</div>
      <div class="flex shrink-0 items-center opacity-60 group-focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" class={boton} disabled={f.depth === 0} title="Subir un nivel" aria-label="Subir un nivel {nombre(f.id)}" onclick={() => nivel(i, -1)}><Icono nombre="format-indent-decrease" tam={18} /></button>
        <button type="button" class={boton} disabled={!puedeSangrar(i)} title="Meter en el de arriba" aria-label="Meter {nombre(f.id)} en el de arriba" onclick={() => nivel(i, 1)}><Icono nombre="format-indent-increase" tam={18} /></button>
        {#if quitable}
          <button type="button" class="{boton} hover:text-rojo" title={etiquetaQuitar} aria-label="{etiquetaQuitar} {nombre(f.id)}" onclick={() => oncambio(liftRow(filas, i))}><Icono nombre="close" tam={18} /></button>
        {/if}
      </div>
    </div>
  {/each}
</div>
