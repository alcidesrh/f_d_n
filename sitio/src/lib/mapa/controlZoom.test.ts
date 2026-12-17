// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import type { Map as MapaLibre } from 'maplibre-gl'
import { ControlZoom } from './controlZoom.ts'

/** Lo que el control usa de un mapa: el zoom, sus límites y los avisos de zoom. */
function mapaFalso(zoomInicial: number, min = 0, max = 22) {
  let zoom = zoomInicial
  const oyentes: Array<() => void> = []
  return {
    getZoom: () => zoom,
    getMinZoom: () => min,
    getMaxZoom: () => max,
    zoomTo: vi.fn<(z: number) => void>((z) => {
      zoom = Math.min(Math.max(z, min), max)
    }),
    on: vi.fn<(evento: string, oyente: () => void) => void>((_evento, oyente) => {
      oyentes.push(oyente)
    }),
    off: vi.fn<(evento: string, oyente: () => void) => void>(),
    /** Cambia el zoom y avisa, como lo hace MapLibre. */
    cambiarZoom(z: number) {
      zoom = z
      oyentes.forEach((o) => o())
    },
  }
}

function montar(control: ControlZoom, mapa: ReturnType<typeof mapaFalso>) {
  const el = control.onAdd(mapa as unknown as MapaLibre)
  return {
    mas: el.querySelector('.maplibregl-ctrl-zoom-in') as HTMLButtonElement,
    menos: el.querySelector('.maplibregl-ctrl-zoom-out') as HTMLButtonElement,
  }
}

describe('ControlZoom', () => {
  it('cada botón suma o resta el paso configurado', () => {
    const mapa = mapaFalso(6)
    const { mas, menos } = montar(new ControlZoom(3), mapa)
    mas.click()
    expect(mapa.zoomTo).toHaveBeenLastCalledWith(9)
    menos.click()
    expect(mapa.zoomTo).toHaveBeenLastCalledWith(6)
  })

  it('sin paso dado, sube y baja un nivel como MapLibre', () => {
    const mapa = mapaFalso(6)
    const { mas, menos } = montar(new ControlZoom(), mapa)
    mas.click()
    expect(mapa.zoomTo).toHaveBeenLastCalledWith(7)
    menos.click()
    expect(mapa.zoomTo).toHaveBeenLastCalledWith(6)
  })

  it('se deshabilita cada botón en su límite y se actualiza al cambiar el zoom', () => {
    const mapa = mapaFalso(21, 0, 22)
    const { mas, menos } = montar(new ControlZoom(2), mapa)
    expect(mas.disabled).toBe(false)
    expect(menos.disabled).toBe(false)
    mapa.cambiarZoom(22)
    expect(mas.disabled).toBe(true)
    expect(mas.getAttribute('aria-disabled')).toBe('true')
    expect(menos.disabled).toBe(false)
    mapa.cambiarZoom(0)
    expect(menos.disabled).toBe(true)
    expect(mas.disabled).toBe(false)
  })

  it('los textos son los de MapLibre en español', () => {
    const { mas, menos } = montar(new ControlZoom(), mapaFalso(6))
    expect(mas.title).toBe('Acercar')
    expect(menos.getAttribute('aria-label')).toBe('Alejar')
  })

  it('al quitarlo deja de escuchar el zoom', () => {
    const mapa = mapaFalso(6)
    const control = new ControlZoom()
    montar(control, mapa)
    control.onRemove()
    expect(mapa.off).toHaveBeenCalledWith('zoom', expect.any(Function))
  })
})
