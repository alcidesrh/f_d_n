/**
 * Un mapa de MapLibre en el elemento dado, con lo que comparten las pantallas:
 * el mapa base propio (teselas en `/mapas/`, o fondo liso si no se prepararon),
 * el tema claro u oscuro de la app (cambia con ella sin perder lo dibujado),
 * controles en español, sin rotar ni inclinar, y el tamaño al día cuando cambia
 * el contenedor. `alListo` corre cuando el mapa puede recibir fuentes y capas.
 * Devuelve la función que lo desmonta.
 */
import type { Map as MapaLibre } from 'maplibre-gl'
import { plegarAtribucion } from './atribucion.ts'
import { ControlZoom } from './controlZoom.ts'
import { combinarEstilo, estiloBase, type ManifiestoMapa, type TemaMapa } from './estilo.ts'
import { LOCALE_ES } from './locale.ts'
import { cargarManifiesto } from './manifiesto.ts'
import { maplibregl } from './maplibre.ts'

/** Centro aproximado de Guatemala y el zoom que la muestra entera. */
const CENTRO: [number, number] = [-90.25, 15.45]
const ZOOM_INICIAL = 6

const temaDeLaApp = (): TemaMapa => (document.documentElement.classList.contains('oscuro') ? 'dark' : 'light')

class AvisoSinFondo {
  #el: HTMLElement | null = null
  onAdd(): HTMLElement {
    this.#el = document.createElement('div')
    this.#el.className = 'maplibregl-ctrl mapa-aviso'
    this.#el.textContent = 'Sin mapa base: falta prepararlo en el servidor (make mapas).'
    return this.#el
  }
  onRemove(): void {
    this.#el?.remove()
  }
}

export interface OpcionesMapa {
  pasoZoom?: number
  /** La vista con la que arranca, calculada con el tamaño del contenedor en ese momento. */
  vista?: () => { centro: [number, number]; zoom: number }
}

export function montarMapa(el: HTMLElement, alListo: (mapa: MapaLibre) => void, opciones: OpcionesMapa = {}): () => void {
  let vivo = true
  let mapa: MapaLibre | null = null
  let manifiesto: ManifiestoMapa | null = null
  let tema: TemaMapa = 'light'
  let observadorTamano: ResizeObserver | undefined
  let observadorTema: MutationObserver | undefined

  function cambiarTema() {
    const nuevo = temaDeLaApp()
    if (!mapa || nuevo === tema) return
    if (!mapa.getStyle()) return void mapa.once('load', cambiarTema)
    tema = nuevo
    mapa.setStyle(estiloBase(manifiesto, tema, location.origin), { transformStyle: combinarEstilo })
  }

  void (async () => {
    manifiesto = await cargarManifiesto()
    if (!vivo) return
    tema = temaDeLaApp()
    const vista = opciones.vista?.()
    try {
      mapa = new maplibregl.Map({
        container: el,
        style: estiloBase(manifiesto, tema, location.origin),
        center: vista?.centro ?? CENTRO,
        zoom: vista?.zoom ?? ZOOM_INICIAL,
        locale: LOCALE_ES,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
        renderWorldCopies: false,
      })
    } catch {
      const aviso = document.createElement('p')
      aviso.className = 'mapa-sin-webgl'
      aviso.textContent = 'Este navegador no puede mostrar el mapa (necesita WebGL 2). Pruebe con otro navegador o active la aceleración por hardware.'
      el.append(aviso)
      return
    }
    const m = mapa
    m.touchZoomRotate.disableRotation()
    m.keyboard.disableRotation()
    m.addControl(new ControlZoom(opciones.pasoZoom), 'top-left')
    if (!manifiesto) m.addControl(new AvisoSinFondo(), 'bottom-left')
    m.once('load', () => {
      if (!vivo) return
      plegarAtribucion(m)
      alListo(m)
    })
    observadorTamano = new ResizeObserver(() => mapa?.resize())
    observadorTamano.observe(el)
    observadorTema = new MutationObserver(cambiarTema)
    observadorTema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  })()

  return () => {
    vivo = false
    observadorTamano?.disconnect()
    observadorTema?.disconnect()
    mapa?.remove()
    mapa = null
  }
}
