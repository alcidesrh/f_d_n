// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { Map as MapaLibre } from 'maplibre-gl'
import { plegarAtribucion } from './atribucion.ts'

describe('plegarAtribucion', () => {
  it('pliega la atribución que MapLibre deja abierta al cargar, sin quitarla', () => {
    const contenedor = document.createElement('div')
    contenedor.innerHTML = '<details class="maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show" open></details>'
    const mapa = { getContainer: () => contenedor } as unknown as MapaLibre
    plegarAtribucion(mapa)
    const caja = contenedor.querySelector('.maplibregl-ctrl-attrib')
    expect(caja).not.toBeNull()
    expect(caja?.classList.contains('maplibregl-compact')).toBe(true)
    expect(caja?.classList.contains('maplibregl-compact-show')).toBe(false)
  })

  it('no falla si el mapa no tiene atribución', () => {
    const contenedor = document.createElement('div')
    const mapa = { getContainer: () => contenedor } as unknown as MapaLibre
    expect(() => plegarAtribucion(mapa)).not.toThrow()
  })
})
