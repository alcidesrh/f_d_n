import { describe, expect, it } from 'vitest'
import { borradorPayload, borradorValido, destinoDe, enlaceValido, idDeIri, rutasNavegables, sinMenu, tipoDe } from './editor.ts'

describe('editor de menús', () => {
  it('lee el id de un IRI', () => expect(idDeIri('/api/menu_items/42')).toBe(42))

  it('un enlace empieza con barra y no tiene espacios', () => {
    expect(enlaceValido('/salidas/chequeo')).toBe(true)
    expect(enlaceValido(' /x ')).toBe(true)
    expect(enlaceValido('salidas')).toBe(false)
    expect(enlaceValido('/a b')).toBe(false)
    expect(enlaceValido(null)).toBe(false)
  })

  it('reconoce el tipo de destino', () => {
    expect(tipoDe({ nombre: '', icon: null, route: null, path: null })).toBe('ruta')
    expect(tipoDe({ id: '/api/menu_items/1', nombre: 'G', icon: null, route: null, path: null })).toBe('grupo')
    expect(tipoDe({ id: '/x/2', nombre: 'E', icon: null, route: null, path: '/a' })).toBe('enlace')
  })

  it('valida y manda solo el destino elegido', () => {
    const b = { nombre: ' Ventas ', icon: null, route: '/api/vue_routes/3', path: '/a' }
    expect(borradorValido(b, 'ruta')).toBe(true)
    expect(borradorPayload(b, 'ruta')).toMatchObject({ nombre: 'Ventas', route: '/api/vue_routes/3', path: null })
    expect(borradorPayload(b, 'grupo')).toMatchObject({ route: null, path: null })
    expect(borradorValido({ ...b, nombre: ' ' }, 'grupo')).toBe(false)
  })

  it('muestra el destino o que solo agrupa', () => {
    expect(destinoDe({ id: 'x', nombre: 'n', icon: null, route: null, path: null })).toBe('Solo agrupa')
    expect(destinoDe({ id: 'x', nombre: 'n', icon: null, route: null, path: '/p' })).toBe('/p')
  })

  it('ofrece solo rutas sin parámetros', () => {
    const r = (id: string, path: string, params: string[] | null, name: string | null = 'x') => ({ id, nombre: id, vueRouteName: name, path, params })
    expect(rutasNavegables([r('a', '/z', null), r('b', '/lista/:entity', ['entity']), r('c', '/a', []), r('d', '/b', null, null)]).map((x) => x.id)).toEqual(['c', 'a'])
  })

  it('quita un menú de todas las áreas', () => {
    expect(sinMenu({ sidebar_left: [1, 2], topbar_right: [2], sidebar_right: [] }, 2)).toEqual({ sidebar_left: [1], topbar_right: [], sidebar_right: [] })
  })
})
