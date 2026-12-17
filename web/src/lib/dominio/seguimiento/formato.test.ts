import { describe, expect, it } from 'vitest'
import { diaIsoDe, duracion } from './formato.ts'

describe('duracion', () => {
  it('dice llegando bajo un minuto, minutos y luego horas con minutos', () => {
    expect(duracion(30)).toBe('llegando')
    expect(duracion(35 * 60)).toBe('35 min')
    expect(duracion(125 * 60)).toBe('2 h 05 min')
  })
})

describe('diaIsoDe', () => {
  it('da el día de Guatemala, no el del reloj del equipo', () => {
    // 2026-03-02 03:00 UTC es todavía el 1 de marzo en Guatemala (UTC−6).
    expect(diaIsoDe(Date.UTC(2026, 2, 2, 3) / 1000)).toBe('2026-03-01')
  })
})
