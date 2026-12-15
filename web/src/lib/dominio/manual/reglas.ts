/**
 * Reglas puras del manual de uso (ADR-083): el árbol desde las filas
 * planas, el camino hasta una entrada, el orden de lectura, la búsqueda,
 * las filas del editor y el texto de un bloque partido en piezas (sin HTML).
 */
import { normalizar } from '#lib/dominio/ayuda/reglas.ts'
import { normalize, rowKey, type OutlineRow } from '#lib/dominio/esquema/outline.ts'
import type { Bloque, EntradaIndice, NodoManual, TipoBloque } from './tipos.ts'

/** Filas planas → árbol, cada nivel por `posicion`. Lo que cuelga de un padre que no llegó, no aparece. */
export function construirArbol(entradas: readonly EntradaIndice[]): NodoManual[] {
  const hijos = new Map<number | null, EntradaIndice[]>()
  for (const e of entradas) hijos.set(e.padre, [...(hijos.get(e.padre) ?? []), e])
  const armar = (padre: number | null, nivel: number): NodoManual[] =>
    (hijos.get(padre) ?? [])
      .sort((a, b) => a.posicion - b.posicion || a.id - b.id)
      .map((entrada) => ({ entrada, nivel, hijos: armar(entrada.id, nivel + 1) }))
  return armar(null, 0)
}

/** Todos los nodos en preorden: el orden en que se leen. */
export function recorrer(arbol: readonly NodoManual[]): NodoManual[] {
  return arbol.flatMap((n) => [n, ...recorrer(n.hijos)])
}

/** De la raíz hasta el padre de `id` (sin ella). */
export function ancestros(entradas: readonly EntradaIndice[], id: number): EntradaIndice[] {
  const porId = new Map(entradas.map((e) => [e.id, e]))
  const camino: EntradaIndice[] = []
  let actual = porId.get(id)?.padre ?? null
  while (actual !== null && !camino.some((e) => e.id === actual)) {
    const e = porId.get(actual)
    if (!e) break
    camino.unshift(e)
    actual = e.padre
  }
  return camino
}

/** El tutorial anterior y el siguiente en orden de lectura. */
export function vecinos(
  arbol: readonly NodoManual[],
  id: number,
): { anterior: EntradaIndice | null; siguiente: EntradaIndice | null } {
  const tutoriales = recorrer(arbol)
    .map((n) => n.entrada)
    .filter((e) => e.tipo === 'tutorial')
  const i = tutoriales.findIndex((e) => e.id === id)
  if (i < 0) return { anterior: null, siguiente: null }
  return { anterior: tutoriales[i - 1] ?? null, siguiente: tutoriales[i + 1] ?? null }
}

/**
 * Ids a la vista con una búsqueda: las entradas cuyo título o resumen tiene
 * todas las palabras, con sus ancestros (para llegar a ellas) y, si es un
 * tema, todo lo que cuelga. `null` sin búsqueda: todo.
 */
export function filtrar(arbol: readonly NodoManual[], busqueda: string): Set<number> | null {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
  if (!palabras.length) return null
  const vistas = new Set<number>()
  const visitar = (nodo: NodoManual, camino: number[]): void => {
    const texto = normalizar(`${nodo.entrada.titulo} ${nodo.entrada.resumen ?? ''}`)
    if (palabras.every((p) => texto.includes(p))) {
      camino.forEach((id) => vistas.add(id))
      recorrer([nodo]).forEach((n) => vistas.add(n.entrada.id))
    }
    nodo.hijos.forEach((h) => visitar(h, [...camino, nodo.entrada.id]))
  }
  arbol.forEach((n) => visitar(n, []))
  return vistas
}

export const iconoDe = (e: Pick<EntradaIndice, 'icono' | 'tipo'>) =>
  e.icono ?? (e.tipo === 'tema' ? 'folder-outline' : 'article-outline')

/** Filas del editor del índice (`OutlineTree`). */
export function filas(arbol: readonly NodoManual[]): OutlineRow[] {
  return recorrer(arbol).map((n) => ({
    key: rowKey(n.entrada.id),
    id: n.entrada.id,
    depth: n.nivel,
  }))
}

/** El orden de las filas del editor aplicado a las entradas (`padre` y `posicion`), para verlo antes de que responda el servidor. */
export function aplicarFilas(
  entradas: readonly EntradaIndice[],
  orden: readonly OutlineRow[],
): EntradaIndice[] {
  const porId = new Map(entradas.map((e) => [e.id, e]))
  const pila: number[] = []
  const cuenta = new Map<number | null, number>()
  const resultado: EntradaIndice[] = []
  for (const fila of normalize(orden)) {
    pila.length = fila.depth
    const padre = fila.depth ? pila[fila.depth - 1]! : null
    const posicion = cuenta.get(padre) ?? 0
    cuenta.set(padre, posicion + 1)
    pila.push(fila.id)
    const e = porId.get(fila.id)
    if (e) resultado.push({ ...e, padre, posicion })
  }
  return resultado
}

// ── Bloques ────────────────────────────────────────────────────────────────

export const TIPOS_BLOQUE: { tipo: TipoBloque; etiqueta: string; icono: string }[] = [
  { tipo: 'titulo', etiqueta: 'Subtítulo', icono: 'title' },
  { tipo: 'texto', etiqueta: 'Texto', icono: 'notes' },
  { tipo: 'aviso', etiqueta: 'Aviso', icono: 'lightbulb-outline' },
  { tipo: 'imagen', etiqueta: 'Imagen', icono: 'image-outline' },
  { tipo: 'video', etiqueta: 'Video', icono: 'smart-display-outline' },
  { tipo: 'documento', etiqueta: 'Documento', icono: 'description-outline' },
]

export function bloqueNuevo(tipo: TipoBloque): Bloque {
  if (tipo === 'texto' || tipo === 'titulo') return { tipo, texto: '' }
  if (tipo === 'aviso') return { tipo, tono: 'consejo', texto: '' }
  return { tipo, recurso: null, pie: null }
}

/** Mueve el bloque `i` una posición (`delta` ±1); fuera de rango, igual. */
export function moverBloque<T>(lista: readonly T[], i: number, delta: number): T[] {
  const j = i + delta
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return [...lista]
  const copia = [...lista]
  ;[copia[i], copia[j]] = [copia[j]!, copia[i]!]
  return copia
}

// ── Texto de un bloque ─────────────────────────────────────────────────────

export type Enlace = { manual: number } | { url: string }

export interface Pieza {
  texto: string
  negrita?: boolean
  enlace?: Enlace
}

export type Parrafo =
  | { tipo: 'parrafo'; piezas: Pieza[] }
  | { tipo: 'vinetas' | 'pasos'; items: Pieza[][] }

const VINETA = /^[-*•]\s+/
const PASO = /^\d{1,3}[.)]\s+/
const MARCA = /\*\*(.+?)\*\*|\[([^\]\n]+)\]\((manual:\d+|https?:\/\/[^\s)]+)\)/g

/**
 * Texto de un bloque → párrafos (separados por una línea en blanco),
 * viñetas («- ») y pasos («1. »), con `**negrita**` y enlaces
 * `[texto](manual:12)` o `[texto](https://…)`. Todo lo demás es texto: se
 * pinta como tal, nunca como HTML.
 */
export function partirTexto(texto: string): Parrafo[] {
  const parrafos: Parrafo[] = []
  for (const bloque of texto.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    let suelto: string[] = []
    const cerrarSuelto = () => {
      if (suelto.length) parrafos.push({ tipo: 'parrafo', piezas: piezas(suelto.join('\n')) })
      suelto = []
    }
    for (const linea of bloque.split('\n')) {
      const tipo = VINETA.test(linea) ? 'vinetas' : PASO.test(linea) ? 'pasos' : null
      if (!tipo) {
        if (linea.trim()) suelto.push(linea.trim())
        continue
      }
      cerrarSuelto()
      const item = piezas(linea.replace(tipo === 'vinetas' ? VINETA : PASO, '').trim())
      const ultimo = parrafos[parrafos.length - 1]
      if (ultimo && ultimo.tipo === tipo) ultimo.items.push(item)
      else parrafos.push({ tipo, items: [item] })
    }
    cerrarSuelto()
  }
  return parrafos
}

export function piezas(texto: string): Pieza[] {
  const resultado: Pieza[] = []
  let desde = 0
  for (const m of texto.matchAll(MARCA)) {
    const inicio = m.index ?? 0
    if (inicio > desde) resultado.push({ texto: texto.slice(desde, inicio) })
    if (m[1] !== undefined) resultado.push({ texto: m[1], negrita: true })
    else {
      const destino = m[3]!
      resultado.push({
        texto: m[2]!,
        enlace: destino.startsWith('manual:')
          ? { manual: Number(destino.slice(7)) }
          : { url: destino },
      })
    }
    desde = inicio + m[0].length
  }
  if (desde < texto.length) resultado.push({ texto: texto.slice(desde) })
  return resultado
}
