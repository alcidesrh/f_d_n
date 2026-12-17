import { describe, expect, it } from 'vitest'
import { diaDe, elegirEmpresas, inicioDeMes, lunesDe, sumarDias } from '#lib/dominio/tablero/dias.ts'

describe('días del tablero', () => {
  it('toma el día de Guatemala, no el de UTC', () => {
    expect(diaDe(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-14')
    expect(diaDe(new Date('2026-12-15T07:00:00Z'))).toBe('2026-12-15')
  })
  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('busca el lunes de la semana', () => {
    expect(lunesDe('2026-12-15')).toBe('2026-12-14')
    expect(lunesDe('2026-12-20')).toBe('2026-12-14')
    expect(lunesDe('2026-12-14')).toBe('2026-12-14')
  })
  it('da el primero del mes', () => expect(inicioDeMes('2026-12-15')).toBe('2026-12-01'))
})

describe('elegirEmpresas', () => {
  it('limpia, ordena y quita las que no están', () => expect(elegirEmpresas([3, 1, 3, 9], [1, 2, 3])).toEqual([1, 3]))
  it('todas marcadas es «Todas»', () => expect(elegirEmpresas([1, 2, 3], [1, 2, 3])).toEqual([]))
})
