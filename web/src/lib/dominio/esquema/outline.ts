/**
 * Árbol como esquema plano con sangría (el de un menú, la jerarquía de
 * roles): cada fila es un nodo con su `depth` (0 = raíz) y el orden del
 * array es el recorrido en preorden.
 * Así el editor pinta todos los nodos "expandidos" y un arrastre solo decide
 * dos números: la fila destino y la sangría.
 *
 * Invariante de un esquema válido: la primera fila tiene `depth` 0 y cada
 * fila tiene como mucho un nivel más que la anterior. Un nodo arrastra
 * consigo su bloque (él y sus descendientes, que son las filas siguientes
 * con `depth` mayor).
 */

/** Nodo del árbol tal como lo guarda/lee el backend (`/menus/{id}/tree`). */
export interface TreeNode {
  id: number
  children?: TreeNode[]
}

export interface OutlineRow {
  /** Clave estable para el v-for y el drag & drop. */
  key: string
  /** Id del nodo (`MenuItem`, `Role`). */
  id: number
  depth: number
}

export const rowKey = (id: number) => `item-${id}`

export function flatten(tree: readonly TreeNode[], depth = 0): OutlineRow[] {
  return tree.flatMap((node) => [
    { key: rowKey(node.id), id: node.id, depth },
    ...flatten(node.children ?? [], depth + 1),
  ])
}

/** Esquema → árbol anidado (normaliza antes, así nunca produce un árbol inválido). */
export function toTree(rows: readonly OutlineRow[]): TreeNode[] {
  const roots: TreeNode[] = []
  const stack: Array<{ depth: number; children: TreeNode[] }> = [{ depth: -1, children: roots }]
  for (const row of normalize(rows)) {
    while (stack.length > 1 && stack[stack.length - 1]!.depth >= row.depth) stack.pop()
    const node: TreeNode = { id: row.id, children: [] }
    stack[stack.length - 1]!.children.push(node)
    stack.push({ depth: row.depth, children: node.children! })
  }
  return roots
}

/** Ajusta cada `depth` al rango válido `[0, anterior + 1]`. */
export function normalize(rows: readonly OutlineRow[]): OutlineRow[] {
  let previous = -1
  return rows.map((row) => {
    const depth = Math.max(0, Math.min(row.depth, previous + 1))
    previous = depth
    return depth === row.depth ? row : { ...row, depth }
  })
}

/** Índice (exclusivo) donde termina el bloque de la fila `index`. */
export function blockEnd(rows: readonly OutlineRow[], index: number): number {
  const depth = rows[index]?.depth ?? 0
  let end = index + 1
  while (end < rows.length && rows[end]!.depth > depth) end++
  return end
}

/** Nodos que no admiten hijos (un tutorial del manual): nada queda debajo de ellos. */
export type IsLeaf = (id: number) => boolean

/**
 * Sangrías válidas para un bloque insertado en la posición `at`: como mucho
 * un nivel más que la fila anterior y, para no dejar huérfana a la fila
 * siguiente, al menos su nivel. Con `isLeaf`, nunca como hijo de una hoja.
 */
export function depthRange(
  rows: readonly OutlineRow[],
  at: number,
  isLeaf?: IsLeaf,
): { min: number; max: number } {
  const previous = rows[at - 1]
  const next = rows[at]
  let max = previous ? previous.depth + 1 : 0
  while (isLeaf && max > 0) {
    const parent = parentAt(rows, at, max)
    if (!parent || !isLeaf(parent.id)) break
    max--
  }
  return { min: Math.min(next?.depth ?? 0, max), max }
}

/** La fila que sería padre de una insertada en `at` con la sangría `depth`. */
function parentAt(rows: readonly OutlineRow[], at: number, depth: number): OutlineRow | undefined {
  for (let i = at - 1; i >= 0; i--) if (rows[i]!.depth === depth - 1) return rows[i]
  return undefined
}

export function clampDepth(
  rows: readonly OutlineRow[],
  at: number,
  depth: number,
  isLeaf?: IsLeaf,
): number {
  const { min, max } = depthRange(rows, at, isLeaf)
  return Math.max(min, Math.min(Math.round(depth), max))
}

/** Inserta `block` en `at` con su raíz en la sangría válida más cercana a `depth`. */
export function placeBlock(
  rows: readonly OutlineRow[],
  block: readonly OutlineRow[],
  at: number,
  depth: number,
  isLeaf?: IsLeaf,
): OutlineRow[] {
  if (block.length === 0) return [...rows]
  const index = Math.max(0, Math.min(at, rows.length))
  const offset = clampDepth(rows, index, depth, isLeaf) - block[0]!.depth
  const moved = block.map((row) => ({ ...row, depth: row.depth + offset }))
  return [...rows.slice(0, index), ...moved, ...rows.slice(index)]
}

/** Separa el bloque de la fila `from`: `{ rest, block }`. */
export function takeBlock(
  rows: readonly OutlineRow[],
  from: number,
): { rest: OutlineRow[]; block: OutlineRow[] } {
  const end = blockEnd(rows, from)
  return { rest: [...rows.slice(0, from), ...rows.slice(end)], block: rows.slice(from, end) }
}

/**
 * Mueve el bloque de la fila `from` a la posición `to` del esquema sin el
 * bloque, con la sangría `depth` (ajustada al rango válido).
 */
export function moveBlock(
  rows: readonly OutlineRow[],
  from: number,
  to: number,
  depth: number,
  isLeaf?: IsLeaf,
): OutlineRow[] {
  const { rest, block } = takeBlock(rows, from)
  return placeBlock(rest, block, to, depth, isLeaf)
}

/**
 * Quita la fila `index` y sube un nivel a sus descendientes (ocupan su
 * lugar), como hace el backend al borrar un `MenuItem` usado en el menú.
 */
export function liftRow(rows: readonly OutlineRow[], index: number): OutlineRow[] {
  const end = blockEnd(rows, index)
  return [
    ...rows.slice(0, index),
    ...rows.slice(index + 1, end).map((row) => ({ ...row, depth: row.depth - 1 })),
    ...rows.slice(end),
  ]
}
