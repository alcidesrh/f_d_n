import { describe, expect, it } from 'vitest'
import { altoDelMapa, GUATEMALA, proporcion, vistaDeCaja } from './encuadre.ts'

describe('encuadre del país', () => {
  it('Guatemala se ve casi cuadrada en Mercator', () => {
    expect(proporcion(GUATEMALA)).toBeGreaterThan(0.95)
    expect(proporcion(GUATEMALA)).toBeLessThan(1.1)
  })

  it('el alto sale del ancho y respeta los límites', () => {
    const libre = altoDelMapa(1000, GUATEMALA, { margen: 0 })
    expect(libre).toBe(Math.round(1000 * proporcion(GUATEMALA)))
    expect(altoDelMapa(1000, GUATEMALA, { maximo: 600 })).toBe(600)
    expect(altoDelMapa(100, GUATEMALA, { minimo: 352 })).toBe(352)
  })

  it('el zoom encaja la caja por el lado que manda', () => {
    const cuadrado = vistaDeCaja(800, 800, GUATEMALA, 0)
    const bajo = vistaDeCaja(800, 400, GUATEMALA, 0)
    expect(bajo.zoom).toBeCloseTo(cuadrado.zoom - Math.log2(800 / 400 / Math.max(1, 1 / proporcion(GUATEMALA))), 0)
    expect(bajo.zoom).toBeLessThan(cuadrado.zoom)
    expect(cuadrado.centro[0]).toBeCloseTo(-90.23, 2)
    expect(cuadrado.zoom).toBeGreaterThan(6)
    expect(cuadrado.zoom).toBeLessThan(8)
  })
})
