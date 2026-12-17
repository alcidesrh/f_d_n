import { describe, expect, it } from 'vitest'
import { conModo, modoDeLaCuenta } from './cuenta.ts'

describe('la apariencia en la cuenta', () => {
  it('lee el modo propio y, sin él, el oscuro del frontend anterior', () => {
    expect(modoDeLaCuenta({ modoWeb: 'sistema', modo: 'dark' })).toBe('sistema')
    expect(modoDeLaCuenta({ modo: 'dark', primario: 'blue' })).toBe('oscuro')
    expect(modoDeLaCuenta({ modo: 'light' })).toBeNull()
    expect(modoDeLaCuenta({ modoWeb: 'morado' })).toBeNull()
    expect(modoDeLaCuenta(null)).toBeNull()
    expect(modoDeLaCuenta(['oscuro'])).toBeNull()
  })
  it('guarda su modo sin borrar lo del frontend anterior', () => {
    expect(conModo({ modo: 'dark', primario: 'blue' }, 'claro')).toEqual({ modo: 'dark', primario: 'blue', modoWeb: 'claro' })
    expect(conModo(null, 'oscuro')).toEqual({ modoWeb: 'oscuro' })
  })
})
