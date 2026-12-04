/**
 * Las rutas en el mapa del inicio sin destino (las de hoy o, con origen, las que salen
 * de ahí), una por una y sin fin: aparece
 * el origen con su nombre, la línea se dibuja hasta el destino en 0.3 a 1 segundo
 * según su largo (`trazo.ts`) y al pasar va develando las paradas; medio segundo
 * después de llegar se desvanece y, ya desvanecida, aparece el origen de la siguiente.
 * Si la siguiente sale del mismo origen, este no se mueve: no se desvanece, la que
 * entra se pone antes de quitar la que sale y su nombre es el mismo chip.
 * Se dibuja en un SVG encima del mapa, con GSAP: MapLibre no repinta nada mientras
 * tanto. Los nombres son los de `EtiquetasMapa` (no se pisan). Se detiene fuera de la
 * pantalla (y con la pestaña oculta, como todo GSAP). Con «reducir movimiento» es igual:
 * dibujar la ruta es lo que se quiere mostrar.
 */
import { gsap } from 'gsap'
import type { Map as MapaLibre } from 'maplibre-gl'
import { EtiquetasMapa } from './etiquetasMapa'
import type { EnclaveMapa, RutaEnCiclo } from './mapaRutas'
import { nombreCorto, repartido } from './recorrido'
import { duracionDibujo, medir, trazoHasta, type Px } from './trazo'

const SVG = 'http://www.w3.org/2000/svg'
/** Segundos: aparecer el origen, aparecer cada parada al pasar la línea, esperar al llegar y desvanecerse. */
const APARECER = 0.35
const PARADA = 0.25
const ESPERA = 0.5
const DESVANECER = 0.4

/** La ruta en turno: lo dibujado, cuánto lleva y su animación. */
interface Turno {
  ruta: RutaEnCiclo
  grupo: SVGGElement
  trazos: SVGPathElement[]
  /** Un punto por estación, con su posición en `ruta.paradas`. */
  puntos: Array<{ i: number; el: SVGCircleElement }>
  avance: { f: number }
  pantalla: Px[]
  en: number[]
  tl: gsap.core.Timeline
}

const elemento = <K extends keyof SVGElementTagNameMap>(nombre: K, clase: string): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG, nombre)
  el.setAttribute('class', clase)
  return el
}

/** Lo dibujado de una ruta fuera: su animación y su SVG (los nombres los cambia o borra quien la quita). */
const soltar = (t: Turno): void => {
  t.tl.kill()
  t.grupo.remove()
}

const origenDe = (r: RutaEnCiclo | undefined): number | undefined => r?.paradas[0]?.id

export class CicloRutas {
  private readonly svg = elemento('svg', 'mapa-ciclo')
  private readonly etiquetas: EtiquetasMapa
  private readonly observador: IntersectionObserver
  private rutas: RutaEnCiclo[] = []
  private clave = ''
  private proxima = 0
  private turno: Turno | null = null
  private aLaVista = true

  constructor(private readonly mapa: MapaLibre) {
    this.svg.setAttribute('aria-hidden', 'true')
    // Encima del lienzo del mapa y debajo de las etiquetas (marcadores del mismo contenedor, después).
    mapa.getCanvas().after(this.svg)
    // Los nombres nacen ocultos: cada uno aparece cuando la línea llega a su parada.
    this.etiquetas = new EtiquetasMapa(mapa, true)
    mapa.on('move', this.proyectar)
    this.observador = new IntersectionObserver(([e]) => this.ver(!!e?.isIntersecting))
    this.observador.observe(mapa.getContainer())
  }

  /** Empieza a pasar esas rutas; si ya pasan esas mismas, sigue donde va. */
  iniciar(rutas: RutaEnCiclo[]): void {
    const clave = rutas.map((r) => r.clave).join('|')
    if (clave === this.clave && this.turno) return
    this.detener()
    this.clave = clave
    this.rutas = rutas
    this.proxima = 0
    this.siguiente()
  }

  /** Se corta el ciclo y se borra lo dibujado. */
  detener(): void {
    this.quitar()
    this.clave = ''
  }

  destruir(): void {
    this.detener()
    this.mapa.off('move', this.proyectar)
    this.observador.disconnect()
    this.svg.remove()
  }

  /** La ruta que sigue, cuando la anterior ya se desvaneció: se pone antes de quitar la anterior. */
  private siguiente(): void {
    const anterior = this.turno
    const ruta = this.rutas[this.proxima++ % Math.max(1, this.rutas.length)]
    if (!ruta) return this.quitar()
    this.turno = this.dibujar(ruta, anterior !== null && origenDe(anterior.ruta) === origenDe(ruta))
    if (anterior) soltar(anterior)
    if (!this.aLaVista) this.turno.tl.pause()
  }

  /** `origenALaVista`: la anterior salía del mismo origen y su punto y su nombre siguen a la vista. */
  private dibujar(ruta: RutaEnCiclo, origenALaVista: boolean): Turno {
    const grupo = elemento('g', 'mapa-ciclo__ruta')
    const trazos = [elemento('path', 'mapa-ciclo__borde'), elemento('path', 'mapa-ciclo__linea')]
    grupo.append(...trazos)
    const ultima = ruta.paradas.length - 1
    const punta = (i: number) => i === 0 || i === ultima
    const estaciones = ruta.paradas.map((e, i) => ({ e, i })).filter(({ e }) => e.estacion)
    const yaSeVe = (i: number) => i === 0 && origenALaVista
    const puntos = estaciones.map(({ i }) => {
      const el = elemento('circle', punta(i) ? 'mapa-ciclo__punta' : 'mapa-ciclo__parada')
      el.setAttribute('r', punta(i) ? '6' : '3.5')
      if (!yaSeVe(i)) el.style.opacity = '0'
      grupo.append(el)
      return { i, el }
    })
    this.svg.append(grupo)
    // Los nombres: primero las puntas y luego las paradas repartidas (si chocan, queda el que va antes). Los
    // que ya estaban siguen siendo el mismo chip: el del origen, si es el mismo, no se mueve ni parpadea.
    const nombre = (e: EnclaveMapa, parada: boolean) => ({ clave: String(e.id), en: [e.lat, e.lng] as [number, number], texto: nombreCorto(e.nombre), parada })
    const [puntas, paradas] = [estaciones.filter(({ i }) => punta(i)), estaciones.filter(({ i }) => !punta(i))]
    this.etiquetas.fijar([...puntas.map(({ e }) => nombre(e, false)), ...repartido(paradas).map(({ e }) => nombre(e, true))])
    const chips = new Map(
      estaciones.flatMap(({ e, i }) => {
        const c = this.etiquetas.chip(String(e.id))
        return c ? [[i, c] as const] : []
      }),
    )

    const turno: Turno = { ruta, grupo, trazos, puntos, avance: { f: 0 }, pantalla: [], en: [], tl: gsap.timeline({ onComplete: () => this.siguiente() }) }
    this.ubicar(turno)
    const mayor = Math.max(0, ...this.rutas.map((r) => medir(this.enPantalla(r.paradas)).largo))
    const dibujo = duracionDibujo(medir(turno.pantalla).largo, mayor)
    const { tl } = turno
    // El origen y su nombre (si no estaban ya); luego la línea, que devela cada parada (y el destino) al pasar.
    for (const { i, el } of puntos) {
      if (yaSeVe(i)) continue
      const chip = chips.get(i)
      const cuando = i === 0 ? 0 : APARECER + dibujo * (turno.en[i] ?? 1)
      tl.fromTo(chip ? [el, chip] : [el], { opacity: 0 }, { opacity: 1, duration: i === 0 ? APARECER : PARADA, ease: 'power1.out' }, cuando)
    }
    tl.to(turno.avance, { f: 1, duration: dibujo, ease: 'none', onUpdate: () => this.pintar(turno) }, APARECER)
    // Medio segundo después de llegar, se desvanece (menos el origen, si la siguiente sale de él); al terminar, la siguiente (`onComplete`).
    const quedaOrigen = origenDe(this.rutas[this.proxima % this.rutas.length]) === origenDe(ruta)
    const sequeda = (i: number) => i === 0 && quedaOrigen
    const salen = [...trazos, ...puntos.filter(({ i }) => !sequeda(i)).map(({ el }) => el), ...[...chips].filter(([i]) => !sequeda(i)).map(([, c]) => c)]
    tl.to(salen, { opacity: 0, duration: DESVANECER, ease: 'power1.inOut' }, APARECER + dibujo + ESPERA)
    return turno
  }

  private enPantalla(paradas: readonly EnclaveMapa[]): Px[] {
    return paradas.map((e) => {
      const { x, y } = this.mapa.project([e.lng, e.lat])
      return [x, y] as const
    })
  }

  /** Dónde queda cada parada en la pantalla (al empezar y cada vez que se mueve el mapa). */
  private ubicar(t: Turno): void {
    t.pantalla = this.enPantalla(t.ruta.paradas)
    t.en = medir(t.pantalla).en
    for (const { i, el } of t.puntos) {
      el.setAttribute('cx', t.pantalla[i]![0].toFixed(1))
      el.setAttribute('cy', t.pantalla[i]![1].toFixed(1))
    }
    this.pintar(t)
  }

  private pintar(t: Turno): void {
    const d = trazoHasta(t.pantalla, t.en, t.avance.f)
    for (const trazo of t.trazos) trazo.setAttribute('d', d)
  }

  private proyectar = (): void => {
    if (this.turno) this.ubicar(this.turno)
  }

  private quitar(): void {
    if (this.turno) soltar(this.turno)
    this.etiquetas.fijar([])
    this.turno = null
  }

  /** Fuera de la pantalla no anima (ni gasta batería); al volver, sigue donde iba. */
  private ver(visible: boolean): void {
    this.aLaVista = visible
    if (visible) this.turno?.tl.resume()
    else this.turno?.tl.pause()
  }
}
