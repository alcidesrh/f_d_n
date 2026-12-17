import { describe, expect, it } from 'vitest'
import { enOklch, leerColor, oklchARgb, rgbAOklch } from './oklch.ts'

describe('oklch', () => {
  it('pasa hex y rgb a oklch, con L de 0 a 1', () => {
    expect(enOklch('#ffffff')).toBe('oklch(1 0 0)')
    expect(enOklch('#000')).toBe('oklch(0 0 0)')
    expect(enOklch('#a8730a')).toBe('oklch(0.596 0.123 76)')
    expect(enOklch('rgba(0, 0, 0, 0.18)')).toBe('oklch(0 0 0 / 0.18)')
  })
  it('deja igual lo que ya es oklch o no es un color', () => {
    expect(enOklch('oklch(0.5 0.1 168)')).toBe('oklch(0.5 0.1 168)')
    expect(enOklch('kind_detail')).toBe('kind_detail')
  })
  it('ida y vuelta sin perder el color', () => {
    for (const hex of ['#2f5da8', '#d4621a', '#5fcfd4', '#8d618b']) {
      const rgb = leerColor(hex)!
      expect(oklchARgb(...rgbAOklch(rgb))).toEqual(rgb)
    }
  })
  it('lee oklch con L en porcentaje', () => {
    expect(leerColor('oklch(100% 0 0)')).toEqual([255, 255, 255, 1])
    expect(leerColor('oklch(0.5 0.1 168 / 0.4)')?.[3]).toBe(0.4)
  })
})
