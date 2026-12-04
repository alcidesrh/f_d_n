import { describe, expect, it, vi } from 'vitest'
import type { Map as MapaLibre } from 'maplibre-gl'
import { ControlBrujula, brujulaDe } from '../brujula'

/** Lo que la brújula usa de un mapa: la cámara, el contenedor y los avisos de giro. */
function mapaFalso() {
  let camara = { centro: [-90, 15] as [number, number], zoom: 6, giro: 0 }
  const oyentes: Array<() => void> = []
  const contenedor = document.createElement('div')
  const avisar = () => oyentes.forEach((o) => o())
  return {
    getBearing: () => camara.giro,
    getZoom: () => camara.zoom,
    getCenter: () => camara.centro,
    // Proyección de juguete (100 px por grado): basta para comparar centros.
    project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: -lat * 100 }),
    getContainer: () => contenedor,
    resetNorth: vi.fn<() => void>(() => {
      camara = { ...camara, giro: 0 }
      avisar()
    }),
    on: vi.fn<(evento: string, oyente: () => void) => void>((_evento, oyente) => {
      oyentes.push(oyente)
    }),
    off: vi.fn<(evento: string, oyente: () => void) => void>(),
    /** Mueve la cámara y avisa del giro, como MapLibre. */
    mover(cambio: Partial<typeof camara>) {
      camara = { ...camara, ...cambio }
      avisar()
    },
  }
}

function montar() {
  const mapa = mapaFalso()
  const control = new ControlBrujula('Orientar al norte')
  const el = control.onAdd(mapa as unknown as MapaLibre)
  const boton = el.querySelector('.maplibregl-ctrl-compass') as HTMLButtonElement
  const aguja = boton.querySelector('.maplibregl-ctrl-icon') as HTMLElement
  return { mapa, control, el, boton, aguja }
}

/** El encuadre girado que deja `encuadrar`: en [-90, 15], zoom 6, girado −36°. */
const girado = (derecho = vi.fn<() => void>()) => ({ center: [-90, 15] as [number, number], zoom: 6, bearing: -36, derecho })

describe('ControlBrujula', () => {
  it('solo se ve con el mapa girado; la aguja señala el norte y el giro queda en --giro-mapa', () => {
    const { mapa, el, boton, aguja } = montar()
    expect(el.style.display).toBe('none')
    expect(boton.title).toBe('Orientar al norte')
    mapa.mover({ giro: -36 })
    expect(el.style.display).toBe('')
    expect(aguja.style.transform).toBe('rotate(36deg)')
    expect(mapa.getContainer().style.getPropertyValue('--giro-mapa')).toBe('-36deg')
  })

  it('al tocarla con el mapa como lo dejó el encuadre girado, lo encuadra derecho y ya no se gira solo', () => {
    const { mapa, control, boton } = montar()
    const encuadre = girado()
    control.recordar(encuadre)
    mapa.mover({ giro: -36 })
    boton.click()
    expect(encuadre.derecho).toHaveBeenCalledOnce()
    expect(mapa.resetNorth).not.toHaveBeenCalled()
    expect(control.enderezado).toBe(true)
  })

  it('si ya lo movieron (otro zoom u otro centro), solo lo endereza donde está', () => {
    for (const movido of [{ zoom: 7 }, { centro: [-89, 15] as [number, number] }]) {
      const { mapa, control, boton } = montar()
      const encuadre = girado()
      control.recordar(encuadre)
      mapa.mover({ giro: -36, ...movido })
      boton.click()
      expect(encuadre.derecho).not.toHaveBeenCalled()
      expect(mapa.resetNorth).toHaveBeenCalledOnce()
    }
  })

  it('brujulaDe da la de cada mapa mientras esté puesta', () => {
    const { mapa, control } = montar()
    const m = mapa as unknown as MapaLibre
    expect(brujulaDe(m)).toBe(control)
    control.onRemove()
    expect(brujulaDe(m)).toBeUndefined()
  })
})
