import { describe, expect, it } from 'vitest'
import { aQuery, diasDelRango, filtroInicial, problemaDelFiltro, problemaDelMonto, quetzales } from '../transacciones'

describe('transacciones con tarjeta', () => {
  it('por defecto busca hoy en la empresa elegida', () => {
    const f = filtroInicial(3, new Date(2026, 10, 29, 15, 20))
    expect(f).toMatchObject({ empresa: 3, desde: '2026-11-29', hasta: '2026-11-29', pagina: 1 })
    expect(aQuery(f)).toBe('empresa=3&desde=2026-11-29&hasta=2026-11-29')
  })

  it('solo manda lo que tiene valor', () => {
    const f = { ...filtroInicial(1, new Date(2026, 10, 29)), referencia: ' 0199a1b2-c3d4 ', tarjeta: '1111', monto: 125.5, pagina: 2 }
    const q = new URLSearchParams(aQuery(f))
    expect(q.get('referencia')).toBe('0199a1b2-c3d4')
    expect(q.get('tarjeta')).toBe('1111')
    expect(q.get('monto')).toBe('125.50')
    expect(q.get('pagina')).toBe('2')
  })

  it('el rango cuenta los dos extremos y no pasa de siete días', () => {
    expect(diasDelRango('2026-11-29', '2026-11-29')).toBe(1)
    expect(diasDelRango('2026-11-23', '2026-11-29')).toBe(7)
    const base = filtroInicial(1, new Date(2026, 10, 29))
    expect(problemaDelFiltro({ ...base, desde: '2026-11-23' })).toBeNull()
    expect(problemaDelFiltro({ ...base, desde: '2026-11-22' })).toContain('7 días o menos')
    expect(problemaDelFiltro({ ...base, desde: '2026-11-30' })).toContain('anterior')
    expect(problemaDelFiltro({ ...base, empresa: null })).toBe('Elija la empresa.')
    expect(problemaDelFiltro({ ...base, tarjeta: '11' })).toContain('4 dígitos')
    expect(problemaDelFiltro({ ...base, referencia: 'abc*' })).toContain('letras, números')
  })

  it('el monto a devolver no pasa del tope', () => {
    expect(quetzales(12550)).toBe('125.50')
    expect(problemaDelMonto(125.5, 12550)).toBeNull()
    expect(problemaDelMonto(125.51, 12550)).toBe('Puede devolver hasta Q 125.50.')
    expect(problemaDelMonto(0, 12550)).toBe('Indique cuánto devolver.')
    expect(problemaDelMonto(null, 12550)).toBe('Indique cuánto devolver.')
    expect(problemaDelMonto(1.005, 12550)).toBe('Use como mucho dos decimales.')
  })
})
