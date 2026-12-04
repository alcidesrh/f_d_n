import { describe, expect, it } from 'vitest'
import { aLngLat, linea, lineas, punto } from '../geo'

describe('geo', () => {
  it('voltea [latitud, longitud] a [longitud, latitud]', () => {
    expect(aLngLat([14.6, -90.5])).toEqual([-90.5, 14.6])
    expect(punto([14.6, -90.5], { n: 1 })).toEqual({ type: 'Feature', geometry: { type: 'Point', coordinates: [-90.5, 14.6] }, properties: { n: 1 } })
  })

  it('una línea necesita dos puntos; lineas descarta las que no lo son', () => {
    expect(linea([[14.6, -90.5]])).toBeNull()
    expect(linea([[14.6, -90.5], [15.5, -90.3]])?.geometry.coordinates).toEqual([[-90.5, 14.6], [-90.3, 15.5]])
    expect(lineas([linea([[14.6, -90.5]]), linea([[14.6, -90.5], [15.5, -90.3]], { color: '#f00' })]).features).toHaveLength(1)
  })
})
