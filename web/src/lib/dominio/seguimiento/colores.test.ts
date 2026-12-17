import { describe, expect, it } from 'vitest'
import { leerColor } from '#lib/ui/oklch.ts'
import { colorEmpresa, oscurecer } from './colores.ts'

describe('colorEmpresa', () => {
  it('da un color fijo por rampa, uno para cada tema', () => {
    expect(colorEmpresa('emerald', false)).toBe('oklch(59.6% 0.145 163.225)')
    expect(colorEmpresa('emerald', true)).toBe('oklch(76.5% 0.177 163.223)')
  })
  it('con una rampa desconocida usa la azul', () => {
    expect(colorEmpresa('nada', false)).toBe(colorEmpresa('blue', false))
  })
})

describe('oscurecer', () => {
  it('mezcla el color con negro', () => {
    expect(leerColor(oscurecer('oklch(1 0 0)', 0.5))).toEqual([128, 128, 128, 1])
    expect(oscurecer('oklch(1 0 0)', 0.5)).toMatch(/^oklch\(/)
    expect(leerColor(oscurecer('#204060', 0))).toEqual([32, 64, 96, 1])
  })
})
