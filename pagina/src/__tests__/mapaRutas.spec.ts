import { describe, expect, it } from 'vitest'
import { COLORES, colorear, encuadreGirado, AZUL, mejorEncuadre, maximos, sinAtajos, sinChoques, sinPicos, tramoDeRuta, tramosUnicos, trayectoria, vista, type DatosMapa, type RutaMapa } from '@/mapaRutas'

const parada = (e: number, s = true, b = true) => ({ e, s, b })
const ruta = (id: number, ids: number[]): RutaMapa => ({ id, nombre: `R${id}`, paradas: ids.map((e) => parada(e)) })

// 1 —— 2 —— 3 —— 4      (4 inactivo: solo forma)
//       \
//        5 —— 6
const datos: DatosMapa = {
  enclaves: [
    { id: 1, nombre: 'Uno', lat: 14, lng: -90, estacion: true },
    { id: 2, nombre: 'Dos', lat: 14.5, lng: -90, estacion: true },
    { id: 3, nombre: 'Tres', lat: 15, lng: -90, estacion: true },
    { id: 4, nombre: 'Cuatro', lat: 15.5, lng: -90, estacion: false },
    { id: 5, nombre: 'Cinco', lat: 14.5, lng: -89, estacion: true },
    { id: 6, nombre: 'Seis', lat: 14.5, lng: -88, estacion: true },
  ],
  rutas: [ruta(1, [1, 2, 3, 4]), ruta(2, [4, 3, 2, 1]), ruta(3, [1, 2, 5, 6]), ruta(4, [1, 2, 3])],
}

describe('tramosUnicos', () => {
  it('cuenta cada tramo una vez, en cualquier sentido', () => {
    expect(tramosUnicos([[1, 2, 3], [3, 2, 1], [2, 5]])).toEqual([[1, 2], [2, 3], [2, 5]])
  })
})

describe('sinAtajos', () => {
  const porId = new Map(datos.enclaves.map((e) => [e.id, e]))
  it('quita el tramo directo cuando la red ya pasa por los enclaves de en medio', () => {
    expect(sinAtajos([[1, 2], [2, 3], [1, 3]], porId)).toEqual([[1, 2], [2, 3]])
  })
  it('deja el tramo si el rodeo es mucho más largo', () => {
    // 1 → 5 directo (~121 km) contra 1 → 2 → 5 (~56 + ~107 km)
    expect(sinAtajos([[1, 2], [2, 5], [1, 5]], porId)).toEqual([[1, 2], [2, 5], [1, 5]])
  })
})

describe('sinPicos', () => {
  const porId = new Map(datos.enclaves.map((e) => [e.id, e]))
  it('quita la parada que hace ir lejos y volver (mal ubicada u ordenada en los datos)', () => {
    expect(sinPicos([1, 6, 2, 3], porId)).toEqual([1, 2, 3])
  })
  it('deja los rodeos razonables y las puntas', () => {
    expect(sinPicos([1, 5, 3], porId)).toEqual([1, 5, 3])
    expect(sinPicos([6, 1, 2], porId)).toEqual([6, 1, 2])
  })
})

describe('tramoDeRuta', () => {
  it('corta la ruta entre origen y destino', () => {
    expect(tramoDeRuta(datos.rutas[0]!, 2, 3)).toEqual([2, 3])
  })
  it('no sirve en sentido contrario', () => {
    expect(tramoDeRuta(datos.rutas[0]!, 3, 1)).toBeNull()
  })
  it('respeta dónde se puede subir y bajar', () => {
    const r: RutaMapa = { id: 9, nombre: 'R9', paradas: [parada(1), parada(2, false, true), parada(3, true, false)] }
    expect(tramoDeRuta(r, 2, 3)).toBeNull()
    expect(tramoDeRuta(r, 1, 3)).toBeNull()
    expect(tramoDeRuta(r, 1, 2)).toEqual([1, 2])
  })
  it('solo con origen va hasta la última parada donde se baja', () => {
    const r: RutaMapa = { id: 9, nombre: 'R9', paradas: [parada(1), parada(2), parada(3, true, false)] }
    expect(tramoDeRuta(r, 1, null)).toEqual([1, 2])
  })
})

describe('maximos', () => {
  it('quita los repetidos y los que son el principio de otro', () => {
    expect(maximos([[1, 2], [1, 2, 3], [1, 2, 3], [1, 5]])).toEqual([[1, 2, 3], [1, 5]])
  })
})

describe('colorear', () => {
  it('los que comparten carretera van con otro color y en otro carril; los demás, con el color menos usado', () => {
    expect(colorear([[1, 2, 3], [1, 2, 5], [7, 8]])).toEqual([
      { color: COLORES[0], carril: 0 },
      { color: COLORES[1], carril: 1 },
      { color: COLORES[2], carril: 0 },
    ])
  })
  it('compartir solo el origen no es compartir carretera', () => {
    expect(colorear([[1, 2], [1, 3]]).map((c) => c.carril)).toEqual([0, 0])
  })
})

describe('trayectoria', () => {
  const porId = new Map(datos.enclaves.map((e) => [e.id, e]))
  it('el camino de la mayoría aunque una ruta tenga sus paradas en otro orden', () => {
    expect(trayectoria([[1, 2, 3], [1, 2, 3], [1, 5, 2, 3]], porId)).toEqual([1, 2, 3])
  })
  it('a igual coincidencia, el más corto', () => {
    expect(trayectoria([[1, 5, 3], [1, 2, 3]], porId)).toEqual([1, 2, 3])
  })
  it('sin caminos, nada', () => {
    expect(trayectoria([], porId)).toBeNull()
  })
})

describe('sinChoques', () => {
  const mapa = [0, 0, 200, 100] as const
  it('cada etiqueta en el primer lugar libre: si a la derecha choca o se sale, a la izquierda; si no cabe, se esconde', () => {
    expect(
      sinChoques(
        [
          [[100, 40, 60, 12]],
          [[110, 45, 60, 12], [20, 45, 60, 12]],
          [[180, 10, 60, 12], [110, 10, 60, 12]],
          [[100, 40, 20, 12], [40, 40, 20, 12]],
        ],
        mapa,
      ),
    ).toEqual([0, 1, 1, -1])
  })

  it('esquiva lo ocupado (los botones del mapa)', () => {
    expect(sinChoques([[[0, 0, 20, 12], [40, 0, 20, 12]]], mapa, 2, [[0, 0, 30, 30]])).toEqual([1])
  })
})

describe('encuadre girado', () => {
  // Una diagonal del suroeste al noreste: en un mapa ancho y bajo, girada cabe más grande.
  const diagonal: Array<[number, number]> = [
    [14, -92],
    [15, -91],
    [16, -90],
    [17, -89],
  ]

  it('derecho, encuadra como fitBounds: los puntos al centro', () => {
    const e = encuadreGirado(diagonal, 600, 300, 40, 0)!
    expect(e.giro).toBe(0)
    expect(e.centro[1]).toBeCloseTo(-90.5, 5)
  })

  it('el giro que más agranda, en el sentido del reloj para una diagonal así', () => {
    const derecho = encuadreGirado(diagonal, 600, 300, 40, 0)!
    const e = mejorEncuadre(diagonal, 600, 300, 40)!
    expect(e.giro).toBeLessThan(-20)
    expect(e.zoom).toBeGreaterThan(derecho.zoom + 0.5)
  })

  it('sin ganar lo bastante, queda derecho', () => {
    const horizontal: Array<[number, number]> = [
      [15, -92],
      [15, -88],
    ]
    expect(mejorEncuadre(horizontal, 600, 300, 40)!.giro).toBe(0)
  })
})

describe('vista', () => {
  it('sin búsqueda: las rutas de hoy (la ida y la vuelta una vez), todas azules, en su carril y con sus puntas', () => {
    const v = vista({ ...datos, hoy: [1, 2, 3] }, null, null)
    expect(v.hoy).toBe(true)
    expect(v.red).toEqual([])
    expect(v.caminos.map((c) => c.clave)).toEqual(['1-2-3-4', '1-2-5-6'])
    expect(v.caminos[0]!.nombre).toBe('Uno ⇄ Cuatro')
    expect(v.caminos[1]!.nombre).toBe('Uno → Seis')
    expect(v.caminos.map((c) => c.color)).toEqual([AZUL, AZUL])
    expect(v.caminos.map((c) => c.carril)).toEqual([0, 1])
    expect(v.extremos.map((e) => e.id)).toEqual([1, 6]) // primero la que toca más rutas; 4 es inactivo
  })

  it('cada ruta de hoy sale del centro de la red: así comparten carril en el mismo sentido', () => {
    const v = vista({ ...datos, rutas: [ruta(1, [3, 2, 1]), ruta(2, [1, 5, 6])], hoy: [1, 2] }, null, null)
    expect(v.caminos.map((c) => c.clave)).toEqual(['1-2-3', '1-5-6'])
    expect(v.caminos[0]!.nombre).toBe('Tres → Uno')
  })

  it('sin búsqueda y sin salidas hoy: la red una sola vez y un punto donde empieza y termina cada ruta', () => {
    const v = vista(datos, null, null)
    expect(v.hoy).toBe(false)
    expect(v.caminos).toEqual([])
    expect(v.red.flat()).toHaveLength(7) // 1-2-3-4 en una línea (4 puntos) + 2-5-6 (3)
    expect(v.puntos.map((e) => e.id).sort()).toEqual([1, 3, 6]) // 4 es inactivo; 2 y 5 son de paso
    expect(v.extremos).toEqual([])
  })

  it('con origen y destino: la trayectoria una vez, con sus paradas y sus nombres', () => {
    const v = vista(datos, 1, 3)
    expect(v.caminos).toHaveLength(1) // las rutas 1 y 4 hacen el mismo camino
    expect(v.caminos[0]!.lineas).toEqual([[[14, -90], [14.5, -90], [15, -90]]])
    expect(v.caminos[0]!.color).toBe(AZUL)
    expect(v.puntos.map((e) => e.id)).toEqual([1, 2, 3])
    expect(v.extremos.map((e) => e.nombre)).toEqual(['Uno', 'Tres'])
    expect(v.intermedios.map((e) => e.nombre)).toEqual(['Dos'])
    expect(v.sinRutas).toBe(false)
  })

  it('un tramo intermedio de una ruta larga', () => {
    const v = vista(datos, 2, 6)
    expect(v.puntos.map((e) => e.id)).toEqual([2, 5, 6])
    expect(v.intermedios.map((e) => e.id)).toEqual([5])
  })

  it('varias rutas por caminos distintos: se dibuja uno solo', () => {
    const d: DatosMapa = { ...datos, rutas: [ruta(1, [1, 2, 3]), ruta(2, [1, 5, 3]), ruta(3, [1, 2, 3])] }
    expect(vista(d, 1, 3).caminos.map((c) => c.clave)).toEqual(['1-2-3'])
  })

  it('sin ruta que los una: avisa', () => {
    const v = vista(datos, 6, 1)
    expect(v.sinRutas).toBe(true)
    expect(v.caminos).toEqual([])
    expect(v.puntos.map((e) => e.id)).toEqual([6, 1])
  })

  it('solo con origen: un camino azul por destino final, con el origen y los finales', () => {
    const v = vista(datos, 1, null)
    // Rutas 1 (1-2-3-4) y 4 (1-2-3, principio de la 1) y 3 (1-2-5-6): quedan dos caminos.
    expect(v.caminos.map((c) => c.clave)).toEqual(['1-2-3-4', '1-2-5-6'])
    expect(v.caminos.map((c) => c.color)).toEqual([AZUL, AZUL])
    expect(v.caminos.map((c) => c.carril)).toEqual([0, 1])
    expect(v.puntos.map((e) => e.id)).toEqual([1, 6]) // 4 es inactivo
  })
})
