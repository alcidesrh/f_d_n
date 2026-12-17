import { describe, expect, it } from 'vitest'
import { esDeNoche } from './cabina.ts'

// Guatemala está en UTC-6 todo el año.
const gt = (hora: string) => new Date(`2026-12-17T${hora}:00-06:00`)

describe('esDeNoche', () => {
  it('es de día entre las 6:00 y las 17:59 de Guatemala', () => {
    expect(esDeNoche(gt('06:00'))).toBe(false)
    expect(esDeNoche(gt('12:30'))).toBe(false)
    expect(esDeNoche(gt('17:59'))).toBe(false)
  })

  it('es de noche desde las 18:00 hasta las 5:59', () => {
    expect(esDeNoche(gt('18:00'))).toBe(true)
    expect(esDeNoche(gt('23:15'))).toBe(true)
    expect(esDeNoche(gt('00:00'))).toBe(true)
    expect(esDeNoche(gt('05:59'))).toBe(true)
  })

  it('no depende de la zona del teléfono', () => {
    expect(esDeNoche(new Date('2026-12-18T01:00:00Z'))).toBe(true) // 19:00 en Guatemala
    expect(esDeNoche(new Date('2026-12-17T15:00:00Z'))).toBe(false) // 9:00 en Guatemala
  })
})
