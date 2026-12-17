import { describe, expect, it } from 'vitest'
import { esAppPiloto, rutaDeLaAppPiloto } from '../app'

describe('app de pilotos', () => {
  it('se reconoce por la marca del User-Agent', () => {
    expect(esAppPiloto('Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile FDN-Piloto/1')).toBe(true)
    expect(esAppPiloto('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0')).toBe(false)
    expect(esAppPiloto('')).toBe(false)
  })

  it('deja abrir las pantallas del piloto y el chat', () => {
    expect(rutaDeLaAppPiloto('/piloto')).toBe(true)
    expect(rutaDeLaAppPiloto('/piloto/salidas')).toBe(true)
    expect(rutaDeLaAppPiloto('/chat/12')).toBe(true)
    expect(rutaDeLaAppPiloto('/pilotos')).toBe(false)
    expect(rutaDeLaAppPiloto('/')).toBe(false)
    expect(rutaDeLaAppPiloto('/afectaciones')).toBe(false)
  })
})
