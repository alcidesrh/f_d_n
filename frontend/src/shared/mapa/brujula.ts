/**
 * La brújula de los mapas que `encuadrar` gira (cuando así lo dibujado se ve más
 * grande): un botón con la aguja al norte que solo se ve con el mapa girado. Al
 * tocarla el mapa se endereza: si sigue como lo dejó el encuadre girado, se vuelve a
 * encuadrar con el norte arriba (para que todo quepa); si ya lo movieron, solo se
 * endereza donde está. Desde entonces ese mapa ya no se gira solo. Arrastrarla no
 * gira el mapa (la del `NavigationControl` de MapLibre sí); usa sus clases para el
 * icono. Publica el giro en `--giro-mapa` para lo que dibuja rumbos encima (los buses).
 */
import type { LngLatLike, Map as MapaLibre } from 'maplibre-gl'
import { LOCALE_ES } from './locale'

/** El encuadre girado vigente: dónde quedó la cámara y cómo encuadrar lo mismo derecho. */
export interface Girado {
  center: LngLatLike
  zoom: number
  bearing: number
  derecho: () => void
}

const brujulas = new WeakMap<MapaLibre, ControlBrujula>()

/** La brújula del mapa, si tiene: sin ella `encuadrar` no lo gira (no habría cómo enderezarlo). */
export const brujulaDe = (mapa: MapaLibre): ControlBrujula | undefined => brujulas.get(mapa)

/** Si la cámara sigue donde la dejó el encuadre girado (nadie la movió). */
function sigueAhi(mapa: MapaLibre, g: Girado): boolean {
  const a = mapa.project(mapa.getCenter())
  const b = mapa.project(g.center)
  return Math.abs(mapa.getZoom() - g.zoom) < 0.01 && Math.abs(mapa.getBearing() - g.bearing) < 0.5 && Math.hypot(a.x - b.x, a.y - b.y) < 2
}

export class ControlBrujula {
  /** La tocaron: el mapa ya no se gira solo. */
  enderezado = false
  private readonly titulo: string
  private mapa: MapaLibre | null = null
  private contenedor: HTMLElement | null = null
  private aguja: HTMLElement | null = null
  private girado: Girado | null = null

  /** `titulo`: el texto del botón (la página web lo da traducido). */
  constructor(titulo = LOCALE_ES['NavigationControl.ResetBearing'] ?? '') {
    this.titulo = titulo
  }

  onAdd(mapa: MapaLibre): HTMLElement {
    this.mapa = mapa
    brujulas.set(mapa, this)
    const boton = document.createElement('button')
    boton.type = 'button'
    boton.className = 'maplibregl-ctrl-compass'
    boton.title = this.titulo
    boton.setAttribute('aria-label', this.titulo)
    this.aguja = document.createElement('span')
    this.aguja.className = 'maplibregl-ctrl-icon'
    this.aguja.setAttribute('aria-hidden', 'true')
    boton.append(this.aguja)
    boton.addEventListener('click', () => this.enderezar())
    this.contenedor = document.createElement('div')
    this.contenedor.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    this.contenedor.addEventListener('contextmenu', (e) => e.preventDefault())
    this.contenedor.append(boton)
    mapa.on('rotate', this.actualizar)
    this.actualizar()
    return this.contenedor
  }

  onRemove(): void {
    if (this.mapa) {
      this.mapa.off('rotate', this.actualizar)
      brujulas.delete(this.mapa)
    }
    this.contenedor?.remove()
    this.mapa = null
  }

  /** El encuadre girado que se acaba de pedir (null: se encuadró derecho). */
  recordar(girado: Girado | null): void {
    this.girado = girado
  }

  private enderezar(): void {
    const m = this.mapa
    if (!m) return
    this.enderezado = true
    const g = this.girado
    this.girado = null
    if (g && sigueAhi(m, g)) g.derecho()
    else m.resetNorth({ duration: 500 })
  }

  /** La aguja señala el norte; la brújula, solo con el mapa girado. */
  private actualizar = (): void => {
    const m = this.mapa
    if (!m || !this.contenedor || !this.aguja) return
    const giro = m.getBearing()
    this.aguja.style.transform = `rotate(${-giro}deg)`
    this.contenedor.style.display = Math.abs(giro) < 0.5 ? 'none' : ''
    m.getContainer().style.setProperty('--giro-mapa', `${giro}deg`)
  }
}
