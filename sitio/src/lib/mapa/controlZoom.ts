/**
 * Los botones + y − del mapa con un paso de zoom propio. El `NavigationControl` de
 * MapLibre siempre suma o resta un nivel; este usa sus mismas clases (iconos y
 * colores del CSS de MapLibre) y sus textos en `LOCALE_ES`.
 */
import type { Map as MapaLibre } from 'maplibre-gl'
import { LOCALE_ES } from './locale.ts'

export class ControlZoom {
  private readonly paso: number
  private mapa: MapaLibre | null = null
  private contenedor: HTMLElement | null = null
  private mas: HTMLButtonElement | null = null
  private menos: HTMLButtonElement | null = null

  /** `paso`: niveles de zoom que suma o resta cada botón (1, como MapLibre). */
  constructor(paso = 1) {
    this.paso = paso
  }

  onAdd(mapa: MapaLibre): HTMLElement {
    this.mapa = mapa
    this.mas = this.boton('maplibregl-ctrl-zoom-in', 'NavigationControl.ZoomIn', this.paso)
    this.menos = this.boton('maplibregl-ctrl-zoom-out', 'NavigationControl.ZoomOut', -this.paso)
    this.contenedor = document.createElement('div')
    this.contenedor.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    this.contenedor.addEventListener('contextmenu', (e) => e.preventDefault())
    this.contenedor.append(this.mas, this.menos)
    mapa.on('zoom', this.actualizar)
    this.actualizar()
    return this.contenedor
  }

  onRemove(): void {
    this.mapa?.off('zoom', this.actualizar)
    this.contenedor?.remove()
    this.mapa = null
  }

  private boton(clase: string, clave: string, delta: number): HTMLButtonElement {
    const texto = LOCALE_ES[clave] ?? ''
    const el = document.createElement('button')
    el.type = 'button'
    el.className = clase
    el.title = texto
    el.setAttribute('aria-label', texto)
    const icono = document.createElement('span')
    icono.className = 'maplibregl-ctrl-icon'
    icono.setAttribute('aria-hidden', 'true')
    el.append(icono)
    el.addEventListener('click', () => this.mover(delta))
    return el
  }

  /** Suma `delta` niveles al zoom actual; MapLibre lo acota al mínimo y al máximo. */
  private mover(delta: number): void {
    if (this.mapa) this.mapa.zoomTo(this.mapa.getZoom() + delta)
  }

  /** Se deshabilita en el límite, como hace MapLibre con sus botones. */
  private actualizar = (): void => {
    if (!this.mapa || !this.mas || !this.menos) return
    const enMax = this.mapa.getZoom() >= this.mapa.getMaxZoom()
    const enMin = this.mapa.getZoom() <= this.mapa.getMinZoom(true)
    this.mas.disabled = enMax
    this.menos.disabled = enMin
    this.mas.setAttribute('aria-disabled', String(enMax))
    this.menos.setAttribute('aria-disabled', String(enMin))
  }
}
