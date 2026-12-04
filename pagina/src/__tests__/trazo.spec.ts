import { describe, expect, it } from 'vitest'
import { duracionDibujo, medir, trazoHasta, type Px } from '@/trazo'

// Una L: 30 px a la derecha y 10 hacia abajo (40 px en total).
const ele: Px[] = [
  [0, 0],
  [30, 0],
  [30, 10],
]

describe('trazo', () => {
  it('mide el largo y en qué fracción de él queda cada vértice', () => {
    expect(medir(ele)).toEqual({ largo: 40, en: [0, 0.75, 1] })
    expect(medir([[5, 5]])).toEqual({ largo: 0, en: [0] })
  })

  it('la línea hasta una fracción termina a medio tramo', () => {
    const { en } = medir(ele)
    expect(trazoHasta(ele, en, 0.5)).toBe('M0.0 0.0L20.0 0.0')
    expect(trazoHasta(ele, en, 0.875)).toBe('M0.0 0.0L30.0 0.0L30.0 5.0')
    expect(trazoHasta(ele, en, 1)).toBe('M0.0 0.0L30.0 0.0L30.0 10.0')
    expect(trazoHasta(ele, en, 0)).toBe('')
  })

  it('se dibuja entre uno y dos segundos', () => {
    expect(duracionDibujo(100)).toBe(1)
    expect(duracionDibujo(375)).toBe(1.5)
    expect(duracionDibujo(2000)).toBe(2)
  })
})
