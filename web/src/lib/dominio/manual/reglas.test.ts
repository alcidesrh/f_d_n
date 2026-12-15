import { describe, expect, it } from 'vitest'
import {
  ancestros,
  aplicarFilas,
  bloqueNuevo,
  construirArbol,
  filas,
  filtrar,
  iconoDe,
  moverBloque,
  partirTexto,
  piezas,
  recorrer,
  vecinos,
} from './reglas.ts'
import type { EntradaIndice } from './tipos.ts'

const e = (
  id: number,
  padre: number | null,
  posicion: number,
  tipo: EntradaIndice['tipo'],
  titulo: string,
  resumen: string | null = null,
): EntradaIndice => ({
  id,
  padre,
  posicion,
  tipo,
  titulo,
  resumen,
  icono: null,
  visible: true,
})

// Venta (1)
//   Taquilla (2)
//     Vender un boleto (3)
//     Reasignar (4)
//   Agencias (5)
// Chat y correo (6)
const ENTRADAS = [
  e(6, null, 1, 'tutorial', 'Chat y correo', 'Conversar con compañeros'),
  e(4, 2, 1, 'tutorial', 'Reasignar'),
  e(1, null, 0, 'tema', 'Venta'),
  e(5, 1, 1, 'tutorial', 'Agencias', 'Saldo y depósitos'),
  e(3, 2, 0, 'tutorial', 'Vender un boleto'),
  e(2, 1, 0, 'tema', 'Taquilla'),
]
const ARBOL = construirArbol(ENTRADAS)
const ids = (lista: { entrada: EntradaIndice }[]) => lista.map((n) => n.entrada.id)

describe('árbol', () => {
  it('arma el árbol por padre y posición, con su nivel', () => {
    expect(ids(recorrer(ARBOL))).toEqual([1, 2, 3, 4, 5, 6])
    expect(recorrer(ARBOL).map((n) => n.nivel)).toEqual([0, 1, 2, 2, 1, 0])
  })

  it('lo que cuelga de un padre que no llegó no aparece', () => {
    expect(ids(recorrer(construirArbol(ENTRADAS.filter((x) => x.id !== 2))))).toEqual([1, 5, 6])
  })

  it('camino desde la raíz', () => {
    expect(ancestros(ENTRADAS, 4).map((x) => x.id)).toEqual([1, 2])
    expect(ancestros(ENTRADAS, 1)).toEqual([])
  })

  it('anterior y siguiente: solo tutoriales, en orden de lectura', () => {
    expect(vecinos(ARBOL, 4)).toMatchObject({ anterior: { id: 3 }, siguiente: { id: 5 } })
    expect(vecinos(ARBOL, 3).anterior).toBeNull()
    expect(vecinos(ARBOL, 6).siguiente).toBeNull()
    expect(vecinos(ARBOL, 1)).toEqual({ anterior: null, siguiente: null })
  })

  it('filas del editor', () => {
    expect(filas(ARBOL).map((f) => [f.id, f.depth])).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 2],
      [5, 1],
      [6, 0],
    ])
  })

  it('el orden del editor vuelve a padre y posición', () => {
    // «Chat y correo» (6) pasa al principio de «Taquilla» (2); «Agencias» (5) sube a la raíz.
    const orden = [
      [1, 0],
      [2, 1],
      [6, 2],
      [3, 2],
      [4, 2],
      [5, 0],
    ].map(([id, depth]) => ({ key: `item-${id}`, id: id!, depth: depth! }))
    const nuevas = aplicarFilas(ENTRADAS, orden)
    expect(nuevas.map((x) => [x.id, x.padre, x.posicion])).toEqual([
      [1, null, 0],
      [2, 1, 0],
      [6, 2, 0],
      [3, 2, 1],
      [4, 2, 2],
      [5, null, 1],
    ])
    expect(ids(recorrer(construirArbol(nuevas)))).toEqual([1, 2, 6, 3, 4, 5])
  })

  it('ícono por defecto según el tipo', () => {
    expect(iconoDe({ icono: null, tipo: 'tema' })).toBe('folder-outline')
    expect(iconoDe({ icono: 'school', tipo: 'tutorial' })).toBe('school')
  })
})

describe('búsqueda', () => {
  it('sin palabras, todo', () => {
    expect(filtrar(ARBOL, '  ')).toBeNull()
  })

  it('coincidencias con sus ancestros, sin tildes ni mayúsculas', () => {
    expect([...filtrar(ARBOL, 'DEPOSITOS')!].sort()).toEqual([1, 5])
    expect([...filtrar(ARBOL, 'companeros')!]).toEqual([6])
  })

  it('un tema que coincide trae todo lo que cuelga', () => {
    expect([...filtrar(ARBOL, 'taquilla')!].sort()).toEqual([1, 2, 3, 4])
  })
})

describe('bloques', () => {
  it('bloque nuevo de cada tipo', () => {
    expect(bloqueNuevo('video')).toEqual({ tipo: 'video', recurso: null, pie: null })
    expect(bloqueNuevo('aviso')).toEqual({ tipo: 'aviso', tono: 'consejo', texto: '' })
  })

  it('mover un bloque', () => {
    expect(moverBloque(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moverBloque(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })
})

describe('texto de un bloque', () => {
  it('párrafos, viñetas y pasos', () => {
    const texto =
      'Para vender:\nabra la venta.\n\n1. Elija la salida\n2) Elija el asiento\n\n- Efectivo\n* Tarjeta\nFin.'
    expect(partirTexto(texto)).toEqual([
      { tipo: 'parrafo', piezas: [{ texto: 'Para vender:\nabra la venta.' }] },
      { tipo: 'pasos', items: [[{ texto: 'Elija la salida' }], [{ texto: 'Elija el asiento' }]] },
      { tipo: 'vinetas', items: [[{ texto: 'Efectivo' }], [{ texto: 'Tarjeta' }]] },
      { tipo: 'parrafo', piezas: [{ texto: 'Fin.' }] },
    ])
  })

  it('negrita y enlaces; lo demás es texto, nunca HTML', () => {
    expect(
      piezas('Pulse **Cobrar**, vea [anular](manual:12) o [la SAT](https://sat.gob.gt).'),
    ).toEqual([
      { texto: 'Pulse ' },
      { texto: 'Cobrar', negrita: true },
      { texto: ', vea ' },
      { texto: 'anular', enlace: { manual: 12 } },
      { texto: ' o ' },
      { texto: 'la SAT', enlace: { url: 'https://sat.gob.gt' } },
      { texto: '.' },
    ])
    expect(piezas('[x](javascript:alert(1)) <b>y</b>')).toEqual([
      { texto: '[x](javascript:alert(1)) <b>y</b>' },
    ])
  })
})
