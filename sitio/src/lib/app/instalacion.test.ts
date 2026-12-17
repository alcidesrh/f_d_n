import { describe, expect, it } from 'vitest'
import { esIos } from './instalacion.ts'

describe('esIos', () => {
  it('reconoce iPhone y iPad', () => {
    expect(esIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', 5)).toBe(true)
    expect(esIos('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 5)).toBe(true)
  })
  it('reconoce el iPad que se presenta como Mac', () => {
    expect(esIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
  })
  it('no confunde una Mac ni un Android', () => {
    expect(esIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(esIos('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(false)
  })
})
