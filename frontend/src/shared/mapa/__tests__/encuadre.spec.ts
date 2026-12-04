import { describe, expect, it } from 'vitest'
import { aPantalla, encuadreGirado, mejorEncuadre, type Encuadre, type Rotulo } from '../encuadre'
import type { LatLng } from '../geo'

/** Lo de más a la izquierda y a la derecha en pantalla: los puntos y el final de cada chip (8 px a la derecha de su punto). */
function extremos(e: Encuadre, puntos: LatLng[], rotulos: Rotulo[], ancho: number, alto: number) {
  const xs = puntos.map((p) => aPantalla(e, p, ancho, alto)[0])
  const finChips = rotulos.map((r) => aPantalla(e, r.en, ancho, alto)[0] + 8 + r.ancho)
  return { izquierda: Math.min(...xs), derecha: Math.max(...xs), finChips: Math.max(...finChips) }
}

describe('encuadre girado', () => {
  // Una diagonal del suroeste al noreste: en un mapa ancho y bajo, girada cabe más grande.
  const diagonal: LatLng[] = [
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
    const horizontal: LatLng[] = [
      [15, -92],
      [15, -88],
    ]
    expect(mejorEncuadre(horizontal, 600, 300, 40)!.giro).toBe(0)
  })

  it('lo que derecho ya llega al zoom máximo no se gira', () => {
    // Unas calles en diagonal: con tope 12, derecho y girado quedan en 12.
    const calles: LatLng[] = [
      [14.6, -90.52],
      [14.61, -90.51],
    ]
    expect(mejorEncuadre(calles, 600, 300, 40, { maxZoom: 12 })!.giro).toBe(0)
    expect(mejorEncuadre(calles, 600, 300, 40, { maxZoom: 18 })!.giro).toBeLessThan(0)
  })

  it('sin puntos no hay encuadre', () => {
    expect(mejorEncuadre([], 600, 300, 40)).toBeNull()
  })

  it('aPantalla deja los puntos en su margen, como fitBounds', () => {
    const e = encuadreGirado(diagonal, 600, 300, 40, 0)!
    const ys = diagonal.map((p) => aPantalla(e, p, 600, 300)[1])
    expect(Math.min(...ys)).toBeCloseTo(40, 6)
    expect(Math.max(...ys)).toBeCloseTo(260, 6)
  })
})

describe('encuadre con chips', () => {
  // Una ruta de sur a norte con el nombre de cada parada a su derecha: derecha cabe sola, los chips se saldrían.
  const ruta: LatLng[] = [
    [14.6, -90.5],
    [15.5, -90.2],
    [16.9, -89.9],
  ]
  const chips: Rotulo[] = ruta.map((en) => ({ en, ancho: 160 }))

  it('derecho, corre los puntos para que los chips quepan a la derecha (hasta 4 px del borde)', () => {
    const e = encuadreGirado(ruta, 400, 400, 30, 0, { rotulos: chips })!
    const { izquierda, finChips } = extremos(e, ruta, chips, 400, 400)
    expect(izquierda).toBeGreaterThanOrEqual(30 - 1e-6)
    expect(finChips).toBeLessThanOrEqual(396 + 1e-6)
  })

  it('girado, ningún chip se sale y el giro solo gana si sigue ganando con ellos', () => {
    const e = mejorEncuadre(ruta, 400, 400, 30, { rotulos: chips })!
    const { izquierda, derecha, finChips } = extremos(e, ruta, chips, 400, 400)
    expect(izquierda).toBeGreaterThanOrEqual(30 - 1e-6)
    expect(derecha).toBeLessThanOrEqual(370 + 1e-6)
    expect(finChips).toBeLessThanOrEqual(396 + 1e-6)
    expect(e.zoom).toBeLessThanOrEqual(mejorEncuadre(ruta, 400, 400, 30)!.zoom)
  })

  it('los chips de lo que no se encuadra no cuentan', () => {
    const lejos: Rotulo = { en: [17.5, -88], ancho: 300 }
    expect(encuadreGirado(ruta, 400, 400, 30, 0, { rotulos: [...chips, lejos] })).toEqual(encuadreGirado(ruta, 400, 400, 30, 0, { rotulos: chips }))
  })
})
