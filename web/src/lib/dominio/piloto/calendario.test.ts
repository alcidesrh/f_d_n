import { describe, expect, it } from 'vitest'
import { diaGuatemala, porDia, rangoDelMes } from './calendario.ts'
import type { SalidaPiloto } from './tipos.ts'

const salida = (id: number, fecha: string): SalidaPiloto => ({ id, fecha, origen: 'A', destino: 'B', bus: '1', estado: 'programada', copiloto: false })

describe('calendario del piloto', () => {
  it('toma el día en la hora de Guatemala', () => {
    expect(diaGuatemala('2026-12-14T03:00:00+00:00')).toBe('2026-12-13')
    expect(diaGuatemala('2026-12-14T07:00:00+00:00')).toBe('2026-12-14')
  })

  it('da el mes entero', () => {
    expect(rangoDelMes(2026, 1)).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' })
    expect(rangoDelMes(2026, 11)).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' })
  })

  it('agrupa por día y ordena por hora', () => {
    const mapa = porDia([salida(2, '2026-12-13T20:00:00-06:00'), salida(1, '2026-12-13T06:00:00-06:00'), salida(3, '2026-12-14T06:00:00-06:00')])
    expect([...mapa.keys()]).toEqual(['2026-12-13', '2026-12-14'])
    expect(mapa.get('2026-12-13')!.map((s) => s.id)).toEqual([1, 2])
  })
})
