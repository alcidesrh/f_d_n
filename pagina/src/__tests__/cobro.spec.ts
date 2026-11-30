import { describe, expect, it } from 'vitest'
import { centavosDeMonto, montoParaApi } from '../modelo'

describe('monto de un enlace de cobro', () => {
  it('entiende punto o coma decimal y separadores de miles', () => {
    expect(centavosDeMonto('125.50')).toBe(12550)
    expect(centavosDeMonto('125,5')).toBe(12550)
    expect(centavosDeMonto('1,250.50')).toBe(125050)
    expect(centavosDeMonto('1.250,50')).toBe(125050)
    expect(centavosDeMonto(' Q 80 ')).toBe(8000)
    expect(centavosDeMonto('1,250')).toBe(125000)
    // El punto de miles también vale (el botón muestra el monto ya leído antes de pagar).
    expect(centavosDeMonto('10.505')).toBe(1050500)
  })

  it('no adivina lo que no se entiende', () => {
    for (const malo of ['', 'abc', '-5', '10.5055', '1,25,0', '1.2.3']) expect(centavosDeMonto(malo)).toBeNull()
  })

  it('lo manda como lo lee el backend', () => {
    expect(montoParaApi(12550)).toBe('125.50')
    expect(montoParaApi(5)).toBe('0.05')
    expect(montoParaApi(100000)).toBe('1000.00')
  })
})
