import { describe, expect, it } from 'vitest'
import { enlace, resolver, rutasParaSincronizar } from './pantallas'

describe('pantallas', () => {
  it('resuelve direcciones fijas antes que las de parámetros', () => {
    expect(resolver('/salidas/calendario')?.pantalla.name).toBe('salidas-calendario')
    expect(resolver('/form/build')?.pantalla.name).toBe('form_build')
    expect(resolver('/form/bus/12')).toMatchObject({ pantalla: { name: 'entity-form' }, params: { entity: 'bus', id: '12' } })
  })

  it('respeta las expresiones de los parámetros', () => {
    expect(resolver('/rutas/nueva')?.pantalla.name).toBe('ruta')
    expect(resolver('/rutas/abc')).toBeNull()
    expect(resolver('/configuracion/usuarios/-3/accesos')?.params).toEqual({ id: '-3' })
    expect(resolver('/chat')?.pantalla.name).toBe('chat')
    expect(resolver('/chat/7')?.params).toEqual({ canal: '7' })
  })

  it('arma enlaces por nombre', () => {
    expect(enlace('dashboard')).toBe('/')
    expect(enlace('entity-list', { entity: 'bus-clase' })).toBe('/lista/bus-clase')
    expect(enlace('entity-list')).toBe('/lista')
    expect(enlace('entity-form')).toBeNull()
    expect(enlace('venta', {}, { salida: '3' })).toBe('/venta?salida=3')
    expect(enlace('no-existe')).toBeNull()
  })

  it('publica capacidades como lista', () => {
    const venta = rutasParaSincronizar().find((r) => r.name === 'venta')
    expect(venta).toEqual({ name: 'venta', path: '/venta', capacidad: ['venta.vender'] })
  })
})
