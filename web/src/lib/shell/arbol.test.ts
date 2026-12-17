import { describe, expect, it, vi } from 'vitest'

vi.mock('#lib/estado/menus.svelte.ts', () => ({ destinoDeItem: (i: { path: string | null }) => i.path }))

const { contieneDestino, destinoActivo, esDestino } = await import('./arbol.ts')

const hoja = (id: number, path: string) => ({ id, label: path, icon: null, route: null, path, children: [] })
const encomienda = { id: 1, label: 'Encomienda', icon: null, route: null, path: null, children: [hoja(2, '/encomiendas'), hoja(3, '/encomiendas/registrar'), hoja(4, '/encomiendas/entregar')] }

describe('opción marcada del menú', () => {
  it('marca solo la más precisa, no la de la ruta padre', () => {
    const destino = destinoActivo([encomienda], '/encomiendas/registrar')
    expect(destino).toBe('/encomiendas/registrar')
    expect(esDestino('/encomiendas', destino)).toBe(false)
    expect(esDestino('/encomiendas/registrar', destino)).toBe(true)
  })

  it('una pantalla hija sin ítem propio marca al padre', () => {
    expect(destinoActivo([encomienda], '/encomiendas/123')).toBe('/encomiendas')
    expect(contieneDestino(encomienda.children, '/encomiendas')).toBe(true)
  })

  it('fuera del menú no marca nada', () => {
    expect(destinoActivo([encomienda], '/venta')).toBeNull()
    expect(contieneDestino(encomienda.children, null)).toBe(false)
  })
})
