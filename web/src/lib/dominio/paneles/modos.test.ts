import { describe, expect, it } from 'vitest'
import { alternar, cambiarModo, leerEstado, modosDesde, volver } from '#lib/dominio/paneles/modos.ts'

describe('modos de la barra lateral', () => {
  it('con textos pasa a solo íconos u oculta', () => expect(modosDesde({ modo: 'abierto', previo: 'mini' })).toEqual(['mini', 'cerrado']))
  it('solo íconos pasa a con textos u oculta', () => expect(modosDesde({ modo: 'mini', previo: 'abierto' })).toEqual(['abierto', 'cerrado']))
  it('oculta solo vuelve al anterior', () => {
    expect(modosDesde({ modo: 'cerrado', previo: 'mini' })).toEqual(['mini'])
    expect(modosDesde({ modo: 'cerrado', previo: 'cerrado' })).toEqual(['abierto'])
  })
  it('cambiar guarda el modo anterior', () => {
    const oculta = cambiarModo({ modo: 'mini', previo: 'abierto' }, 'cerrado')
    expect(oculta).toEqual({ modo: 'cerrado', previo: 'mini' })
    expect(volver(oculta)).toEqual({ modo: 'mini', previo: 'cerrado' })
  })
  it('el mismo modo no cambia nada', () => {
    const e = { modo: 'abierto', previo: 'mini' } as const
    expect(cambiarModo(e, 'abierto')).toBe(e)
  })
  it('lee lo guardado solo si sirve', () => {
    const inicial = { modo: 'abierto', previo: 'mini' } as const
    expect(leerEstado({ modo: 'mini', previo: 'cerrado' }, inicial)).toEqual({ modo: 'mini', previo: 'cerrado' })
    expect(leerEstado({ modo: 'open' }, inicial)).toBe(inicial)
    expect(leerEstado({ modo: 'cerrado', previo: 'x' }, inicial)).toEqual({ modo: 'cerrado', previo: 'mini' })
    expect(leerEstado(null, inicial)).toBe(inicial)
  })
})

describe('acordeón', () => {
  it('abrir uno cierra el hermano', () => expect(alternar(3, 5)).toBe(5))
  it('tocar el abierto lo cierra', () => expect(alternar(5, 5)).toBeNull())
  it('desde todos cerrados abre', () => expect(alternar(null, 2)).toBe(2))
})
