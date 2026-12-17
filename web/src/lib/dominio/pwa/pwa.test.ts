import { describe, expect, it } from 'vitest'
import { avisoDelTelefono, claveEnBytes, estadoNativo, mismaClave, pideGuiaIos, rutaDeAviso } from './pwa.ts'

describe('estadoNativo', () => {
  const base = { disponible: true, permiso: 'granted' as const, token: 'abc', mio: true }
  it('activas con permiso, token y registro propio', () => expect(estadoNativo(base)).toBe('activas'))
  it('sin Firebase en el servidor no hay nada que ofrecer', () => expect(estadoNativo({ ...base, disponible: false })).toBe('no-disponible'))
  it('bloqueadas si el teléfono las negó', () => expect(estadoNativo({ ...base, permiso: 'denied' })).toBe('bloqueadas'))
  it('apagadas si el registro es de otro usuario o falta', () => {
    expect(estadoNativo({ ...base, mio: false })).toBe('apagadas')
    expect(estadoNativo({ ...base, token: null })).toBe('apagadas')
    expect(estadoNativo({ ...base, permiso: 'prompt' })).toBe('apagadas')
  })
})

describe('rutaDeAviso', () => {
  it('acepta rutas de la app', () => expect(rutaDeAviso({ url: '/chat/7' })).toBe('/chat/7'))
  it('rechaza otros sitios y datos raros', () => {
    expect(rutaDeAviso({ url: '//evil.example/x' })).toBeNull()
    expect(rutaDeAviso({ url: 'https://evil.example' })).toBeNull()
    expect(rutaDeAviso({ url: '/\\evil' })).toBeNull()
    expect(rutaDeAviso({ url: 7 })).toBeNull()
    expect(rutaDeAviso(null)).toBeNull()
  })
})

describe('claves VAPID', () => {
  it('pasa base64url a bytes', () => expect([...claveEnBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239]))
  it('compara la clave de la suscripción', () => {
    expect(mismaClave(new Uint8Array([1, 2, 3, 255, 239]).buffer, 'AQID_-8')).toBe(true)
    expect(mismaClave(new Uint8Array([1, 2]).buffer, 'AQID_-8')).toBe(false)
    expect(mismaClave(null, 'AQID_-8')).toBe(true)
  })
})

describe('pideGuiaIos', () => {
  it('iPhone sin instalar', () => expect(pideGuiaIos('Mozilla (iPhone; CPU iPhone OS 18)', 5, false)).toBe(true))
  it('iPad que se presenta como Mac', () => expect(pideGuiaIos('Mozilla (Macintosh; Intel Mac OS X)', 5, false)).toBe(true))
  it('Mac de verdad o ya instalada', () => {
    expect(pideGuiaIos('Mozilla (Macintosh; Intel Mac OS X)', 0, false)).toBe(false)
    expect(pideGuiaIos('Mozilla (iPhone)', 5, true)).toBe(false)
  })
})

describe('avisoDelTelefono', () => {
  it('nada si están activas o aún no se sabe', () => {
    expect(avisoDelTelefono('activas')).toBeNull()
    expect(avisoDelTelefono(null)).toBeNull()
  })
  it('incluye el error', () => expect(avisoDelTelefono('error', 'Firebase no respondió')).toContain('Firebase no respondió'))
})
