import { describe, expect, it } from 'vitest'
import { faltaEnClave, seccionDe } from './secciones.ts'

describe('secciones de Mi cuenta', () => {
  it('abre la pedida o, si no existe, el perfil', () => {
    expect(seccionDe('seguridad')).toBe('seguridad')
    expect(seccionDe('otra')).toBe('perfil')
    expect(seccionDe(null)).toBe('perfil')
  })

  it('pide la actual, la nueva y que coincidan', () => {
    expect(faltaEnClave('', 'a', 'a')).toMatch(/actual/)
    expect(faltaEnClave('x', '', '')).toMatch(/nueva/)
    expect(faltaEnClave('x', 'a', 'b')).toMatch(/no coinciden/)
    expect(faltaEnClave('x', 'a', 'a')).toBeNull()
  })
})
