import { describe, expect, it } from 'vitest'
import { colorEmpresa, oscurecer } from './colores.ts'

describe('colorEmpresa', () => {
  it('da un color fijo por rampa, uno para cada tema', () => {
    expect(colorEmpresa('emerald', false)).toBe('#059669')
    expect(colorEmpresa('emerald', true)).toBe('#34d399')
  })
  it('con una rampa desconocida usa la azul', () => {
    expect(colorEmpresa('nada', false)).toBe(colorEmpresa('blue', false))
  })
})

describe('oscurecer', () => {
  it('mezcla el color con negro', () => {
    expect(oscurecer('#ffffff', 0.5)).toBe('#808080')
    expect(oscurecer('#204060', 0)).toBe('#204060')
  })
})
