import { describe, expect, it } from 'vitest'
import { aQuery, comoQuedo, diasDelRango, filtroInicial, marcableNoSalio, problemaDelFiltro, problemaDelMonto, quetzales, resolucion } from './transacciones.ts'
import type { Reembolso } from './tipos.ts'

describe('transacciones con tarjeta', () => {
  it('por defecto busca hoy en la empresa elegida', () => {
    const f = filtroInicial(3, new Date(2026, 10, 29, 15, 20))
    expect(f).toMatchObject({ empresa: 3, desde: '2026-11-29', hasta: '2026-11-29', pagina: 1 })
    expect(aQuery(f)).toBe('empresa=3&desde=2026-11-29&hasta=2026-11-29')
  })

  it('solo manda lo que tiene valor', () => {
    const f = { ...filtroInicial(1, new Date(2026, 10, 29)), referencia: ' 0199a1b2-c3d4 ', correo: ' Ana@Ejemplo.com ', tarjeta: '1111', monto: 125.5, pagina: 2 }
    const q = new URLSearchParams(aQuery(f))
    expect(q.get('referencia')).toBe('0199a1b2-c3d4')
    expect(q.get('correo')).toBe('ana@ejemplo.com')
    expect(q.get('tarjeta')).toBe('1111')
    expect(q.get('monto')).toBe('125.50')
    expect(q.get('pagina')).toBe('2')
  })

  it('el rango cuenta los dos extremos y no pasa de 180 días', () => {
    expect(diasDelRango('2026-11-29', '2026-11-29')).toBe(1)
    expect(diasDelRango('2026-06-03', '2026-11-29')).toBe(180)
    const base = filtroInicial(1, new Date(2026, 10, 29))
    expect(problemaDelFiltro({ ...base, desde: '2026-06-03' })).toBeNull()
    expect(problemaDelFiltro({ ...base, desde: '2026-06-02' })).toContain('180 días o menos')
    expect(problemaDelFiltro({ ...base, correo: 'ana@ejemplo.com' })).toBeNull()
    expect(problemaDelFiltro({ ...base, correo: 'ana' })).toContain('correo completo')
    expect(problemaDelFiltro({ ...base, correo: 'ana*@ejemplo.com' })).toContain('correo completo')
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

  it('una devolución sin respuesta se marca como «no salió» pasada la espera', () => {
    const incierta: Reembolso = {
      id: 7,
      tipo: 'reembolso',
      estado: 'incierto',
      monto: { centavos: 5000, moneda: 'GTQ', texto: 'Q 50.00' },
      motivo: 'Boletos anulados',
      referencia: null,
      mensaje: 'La pasarela no respondió.',
      usuario: { id: 1, nombre: 'Ana' },
      creado: '2026-11-29T10:00:00-06:00',
      resuelto: null,
      noSalioDesde: '2026-11-29T10:30:00-06:00',
    }
    expect(marcableNoSalio(incierta, Date.parse('2026-11-29T10:29:00-06:00'))).toBe(false)
    expect(marcableNoSalio(incierta, Date.parse('2026-11-29T10:30:00-06:00'))).toBe(true)
    expect(marcableNoSalio({ ...incierta, estado: 'aprobado', noSalioDesde: null }, Date.parse('2026-11-29T11:00:00-06:00'))).toBe(false)

    expect(resolucion(incierta)).toBeNull()
    const marcada = { ...incierta, estado: 'rechazado' as const, resuelto: { fecha: '2026-11-29T10:40:00-06:00', usuario: { id: 2, nombre: 'Luis' }, nota: 'No aparece' } }
    expect(resolucion(marcada)).toBe('Marcada como «no salió» por Luis: No aparece')
    const confirmada = { ...incierta, estado: 'aprobado' as const, resuelto: { fecha: '2026-11-29T10:05:00-06:00', usuario: null, nota: null } }
    expect(resolucion(confirmada)).toContain('salió')

    // Si la misma respuesta ya la confirmó, manda el detalle.
    expect(comoQuedo(incierta, [confirmada]).estado).toBe('aprobado')
    expect(comoQuedo(incierta, []).estado).toBe('incierto')
  })
})
