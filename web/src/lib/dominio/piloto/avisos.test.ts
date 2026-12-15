import { describe, expect, it } from 'vitest'
import { enlaceInterno } from './avisos.ts'

describe('enlaces de los avisos del piloto', () => {
  it('abre dentro de la app los enlaces a la propia app', () => {
    expect(enlaceInterno('https://fdn.example/piloto/salidas?dia=2026-12-14', 'https://fdn.example')).toBe('/piloto/salidas?dia=2026-12-14')
  })

  it('deja afuera los de otro sitio y los que no son enlaces', () => {
    expect(enlaceInterno('https://otro.example/piloto', 'https://fdn.example')).toBeNull()
    expect(enlaceInterno('no es un enlace', 'https://fdn.example')).toBeNull()
  })
})
