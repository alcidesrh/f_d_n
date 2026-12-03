import { describe, expect, it } from 'vitest'
import { sinAtajos, tramoDeRuta, tramosUnicos, vista, type DatosMapa, type RutaMapa } from '@/mapaRutas'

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

describe('vista', () => {
  it('sin búsqueda: la red una sola vez y las estaciones activas', () => {
    const v = vista(datos, null, null)
    expect(v.tramos).toEqual([])
    expect(v.red.flat()).toHaveLength(7) // 1-2-3-4 en una línea (4 puntos) + 2-5-6 (3)
    expect(v.puntos.map((e) => e.id).sort()).toEqual([1, 2, 3, 5, 6])
    expect(v.opciones).toEqual([])
  })

  it('con origen y destino: el tramo del viaje, sus enclaves y una opción por camino', () => {
    const v = vista(datos, 1, 3)
    expect(v.tramos).toEqual([[[14, -90], [14.5, -90], [15, -90]]])
    expect(v.puntos.map((e) => e.id)).toEqual([1, 2, 3])
    expect(v.extremos.map((e) => e.nombre)).toEqual(['Uno', 'Tres'])
    expect(v.opciones).toHaveLength(1) // las rutas 1 y 4 hacen el mismo camino
    expect(v.opciones[0]).toMatchObject({ via: null, paradas: 1 })
    expect(v.sinRutas).toBe(false)
  })

  it('un tramo intermedio de una ruta larga', () => {
    const v = vista(datos, 2, 6)
    expect(v.puntos.map((e) => e.id)).toEqual([2, 5, 6])
    expect(v.opciones[0]!.paradas).toBe(1)
  })

  it('cada opción se distingue por un enclave por el que solo ella pasa', () => {
    const d: DatosMapa = { ...datos, rutas: [ruta(1, [1, 2, 3]), ruta(2, [1, 5, 3])] }
    expect(vista(d, 1, 3).opciones.map((o) => o.via)).toEqual(['Dos', 'Cinco'])
  })

  it('sin ruta que los una: avisa', () => {
    const v = vista(datos, 6, 1)
    expect(v.sinRutas).toBe(true)
    expect(v.tramos).toEqual([])
    expect(v.puntos.map((e) => e.id)).toEqual([6, 1])
  })

  it('solo con origen: lo que se recorre desde ahí, sin opciones', () => {
    const v = vista(datos, 5, null)
    expect(v.puntos.map((e) => e.id)).toEqual([5, 6])
    expect(v.opciones).toEqual([])
  })
})
