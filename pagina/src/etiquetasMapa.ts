/**
 * Etiquetas del mapa de rutas que no se pisan (DOM sobre el mapa, como `Etiquetas`
 * del frontend: no dependen de las fuentes del mapa base). Cada una va a la derecha
 * de su punto o, si ahí choca con otra o se sale, a la izquierda, arriba o abajo; si
 * en ningún lado cabe, se esconde hasta que el cliente acerque el mapa. Se acomodan
 * al soltar el mapa (mover, acercar) y al cambiar de tamaño. Las de en medio de un
 * viaje van con un chip claro, que no compite con el de las puntas. Esquivan los
 * botones del mapa y lo marcado con `data-obstaculo` encima de él. Al pasar el
 * puntero por una se avisa (`alPasar`) y con `solo` se ven únicamente las dadas.
 * Con `ocultas`, nacen transparentes y quien las usa decide cuándo se ven (el ciclo de
 * rutas): ocultarlas después de creadas dejaría verlas un instante si el CSS anima la
 * opacidad («reducir movimiento» deja transiciones de 0.01 ms en todo).
 */
import type { Map as MapaLibre, Marker } from 'maplibre-gl'
import { aLngLat, type LatLng } from '@/shared/mapa/geo'
import { maplibregl } from '@/shared/mapa/maplibre'
import { sinChoques, type Caja } from './mapaRutas'

export interface EtiquetaMapa {
  clave: string
  en: LatLng
  texto: string
  /** Parada de en medio del viaje: chip claro. */
  parada?: boolean
}

/** Distancia del chip a su punto, en px (las mismas de `.mapa-etiqueta > .mapa-chip`): al lado y arriba o abajo. */
const AL_LADO = 9
const ENCIMA = 8
/** Clase de cada lugar, en el orden en que se prueban (el primero, a la derecha, no lleva). */
const LADOS = ['', 'mapa-chip--izquierda', 'mapa-chip--arriba', 'mapa-chip--abajo']

interface Puesta {
  etiqueta: EtiquetaMapa
  marca: Marker
  chip: HTMLElement
  ancho: number
  alto: number
}

export class EtiquetasMapa {
  private puestas: Puesta[] = []
  private visibles: ReadonlySet<string> | null = null
  private readonly alSoltar = () => this.acomodar()

  constructor(
    private readonly mapa: MapaLibre,
    private readonly alPasar: (clave: string | null) => void = () => {},
    private readonly ocultas = false,
  ) {
    mapa.on('moveend', this.alSoltar)
    mapa.on('resize', this.alSoltar)
  }

  /** Las etiquetas en orden de prioridad: si dos chocan, queda la que va antes. */
  fijar(lista: EtiquetaMapa[]): void {
    const previas = new Map(this.puestas.map((p) => [p.etiqueta.clave, p]))
    this.puestas = lista.map((etiqueta) => {
      const previa = previas.get(etiqueta.clave)
      previas.delete(etiqueta.clave)
      const p = previa ?? this.crear(etiqueta)
      p.etiqueta = etiqueta
      p.marca.setLngLat(aLngLat(etiqueta.en))
      p.chip.className = etiqueta.parada ? 'mapa-chip mapa-chip--parada' : 'mapa-chip'
      if (p.chip.textContent !== etiqueta.texto) p.chip.textContent = etiqueta.texto
      return p
    })
    for (const p of previas.values()) p.marca.remove()
    // Se miden después de escribirlas todas: un solo cálculo del layout.
    for (const p of this.puestas) [p.ancho, p.alto] = [p.chip.offsetWidth, p.chip.offsetHeight]
    this.acomodar()
  }

  /** Solo esas etiquetas (por clave); null, todas. */
  solo(claves: ReadonlySet<string> | null): void {
    this.visibles = claves
    this.acomodar()
  }

  /** El chip de una etiqueta, para animarlo (dónde va lo decide `acomodar`). */
  chip(clave: string): HTMLElement | undefined {
    return this.puestas.find((p) => p.etiqueta.clave === clave)?.chip
  }

  acomodar(): void {
    const contenedor = this.mapa.getContainer()
    const { clientWidth, clientHeight } = contenedor
    const origen = contenedor.getBoundingClientRect()
    const ocupadas = [...contenedor.querySelectorAll('.maplibregl-ctrl'), ...(contenedor.parentElement?.querySelectorAll('[data-obstaculo]') ?? [])].map((el): Caja => {
      const r = el.getBoundingClientRect()
      return [r.left - origen.left, r.top - origen.top, r.width, r.height]
    })
    const fuera = (p: Puesta) => this.visibles !== null && !this.visibles.has(p.etiqueta.clave)
    const lugares = this.puestas.map((p): Caja[] => {
      const { etiqueta, ancho, alto } = p
      if (fuera(p)) return []
      const { x, y } = this.mapa.project(aLngLat(etiqueta.en))
      return [
        [x + AL_LADO, y - alto / 2, ancho, alto],
        [x - AL_LADO - ancho, y - alto / 2, ancho, alto],
        [x - ancho / 2, y - ENCIMA - alto, ancho, alto],
        [x - ancho / 2, y + ENCIMA, ancho, alto],
      ]
    })
    sinChoques(lugares, [0, 0, clientWidth, clientHeight], 2, ocupadas).forEach((lugar, i) => {
      const { chip } = this.puestas[i]!
      LADOS.forEach((clase, k) => clase && chip.classList.toggle(clase, k === lugar))
      chip.style.visibility = lugar < 0 ? 'hidden' : ''
    })
  }

  private crear(etiqueta: EtiquetaMapa): Puesta {
    const el = document.createElement('div')
    el.className = 'mapa-etiqueta'
    el.setAttribute('aria-hidden', 'true')
    const chip = document.createElement('div')
    if (this.ocultas) chip.style.opacity = '0'
    el.append(chip)
    chip.addEventListener('mouseenter', () => this.alPasar(p.etiqueta.clave))
    chip.addEventListener('mouseleave', () => this.alPasar(null))
    const marca = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(aLngLat(etiqueta.en)).addTo(this.mapa)
    const p: Puesta = { etiqueta, marca, chip, ancho: 0, alto: 0 }
    return p
  }
}
