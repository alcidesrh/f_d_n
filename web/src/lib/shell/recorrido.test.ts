import { describe, expect, it } from 'vitest'
import { anotarPaso, leerPasos, type Paso } from './recorrido.ts'

const paso = (pantalla: string, href = `/${pantalla}`): Paso => ({ pantalla, href, titulo: pantalla, icono: 'circle' })

describe('recorrido de pantallas', () => {
  it('guarda como máximo las cuatro últimas, la actual al final', () => {
    let pasos: Paso[] = []
    for (const p of ['a', 'b', 'c', 'd', 'e']) pasos = anotarPaso(pasos, paso(p))
    expect(pasos.map((p) => p.pantalla)).toEqual(['b', 'c', 'd', 'e'])
  })

  it('no repite pantalla: la vuelve a poner al final con su dirección nueva', () => {
    let pasos = [paso('venta'), paso('boletos'), paso('encomiendas')]
    pasos = anotarPaso(pasos, paso('venta', '/venta?fecha=2026-12-17'))
    expect(pasos.map((p) => p.pantalla)).toEqual(['boletos', 'encomiendas', 'venta'])
    expect(pasos.at(-1)!.href).toBe('/venta?fecha=2026-12-17')
  })

  it('descarta lo guardado que no tiene forma de paso o sale del sitio', () => {
    const texto = JSON.stringify([paso('a'), { pantalla: 'x' }, { ...paso('b'), href: 'https://otro.sitio' }, paso('c')])
    expect(leerPasos(texto).map((p) => p.pantalla)).toEqual(['a', 'c'])
    expect(leerPasos('no es json')).toEqual([])
    expect(leerPasos(null)).toEqual([])
  })
})
