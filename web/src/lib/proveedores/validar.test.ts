import { describe, expect, it } from 'vitest'
import { claveValida, direccionValida, dominioDe, dominioValido, urlValida } from './validar.ts'

describe('validaciones de proveedores', () => {
  it('dominios', () => {
    expect(dominioValido('fuentesdelnorte.com')).toBe(true)
    expect(dominioValido('correo.Ejemplo.com')).toBe(true)
    expect(dominioValido('sin-punto')).toBe(false)
    expect(dominioValido('-malo.com')).toBe(false)
  })
  it('direcciones', () => {
    expect(direccionValida('boletos@ejemplo.com')).toBe(true)
    expect(direccionValida('boletos@ejemplo')).toBe(false)
    expect(dominioDe('Boletos@Ejemplo.COM')).toBe('ejemplo.com')
  })
  it('clave del webhook: vacía o 32 bytes en base64', () => {
    expect(claveValida('')).toBe(true)
    expect(claveValida(btoa('x'.repeat(32)))).toBe(true)
    expect(claveValida(btoa('x'.repeat(31)))).toBe(false)
    expect(claveValida('%%%')).toBe(false)
  })
  it('URL solo https', () => {
    expect(urlValida('https://api.cybersource.com')).toBe(true)
    expect(urlValida('http://api.cybersource.com')).toBe(false)
    expect(urlValida('nada')).toBe(false)
  })
})
