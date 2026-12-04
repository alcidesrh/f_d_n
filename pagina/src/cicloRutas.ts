/**
 * Las rutas de hoy en el mapa del inicio sin búsqueda, una por una y sin fin: aparece
 * el origen con su nombre, la línea se dibuja hasta el destino en 2.5 a 4 segundos
 * según su largo (`trazo.ts`) y al pasar va develando las paradas; medio segundo
 * después de llegar se desvanece mientras aparece el origen de la siguiente, cuya
 * línea empieza cuando la anterior ya no está (muchas comparten carretera: se verían
 * encimadas). Se dibuja en un SVG encima
 * del mapa, con GSAP: MapLibre no repinta nada mientras tanto. Los nombres son los de
 * `EtiquetasMapa` (no se pisan), uno de dos juegos que se turnan las rutas. Se detiene
 * fuera de la pantalla (y con la pestaña oculta, como todo GSAP); con «reducir
 * movimiento», cada ruta sale entera y se queda unos segundos.
 */
import { gsap } from 'gsap'
import type { Map as MapaLibre } from 'maplibre-gl'
import { EtiquetasMapa } from './etiquetasMapa'
import type { EnclaveMapa, RutaEnCiclo } from './mapaRutas'
import { nombreCorto, repartido } from './recorrido'
import { duracionDibujo, medir, trazoHasta, type Px } from './trazo'

const SVG = 'http://www.w3.org/2000/svg'
/**
 * Segundos: aparecer el origen (mientras se desvanece la anterior), empezar la línea (ya
 * sin la anterior), cada parada, esperar al llegar y, sin movimiento, cada ruta entera.
 */
const APARECER = 0.35
const DESVANECER = 0.35
const LINEA = 0.45
const PARADA = 0.25
const ESPERA = 0.5
const QUIETA = 3

/** La ruta en turno: lo dibujado, cuánto lleva y su animación. */
interface Turno {
  ruta: RutaEnCiclo
  grupo: SVGGElement
  trazos: SVGPathElement[]
  /** Un punto por estación, con su posición en `ruta.paradas`. */
  puntos: Array<{ i: number; el: SVGCircleElement }>
  etiquetas: EtiquetasMapa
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

export class CicloRutas {
  private readonly svg = elemento('svg', 'mapa-ciclo')
  private readonly juegos: [EtiquetasMapa, EtiquetasMapa]
  private readonly observador: IntersectionObserver
  private readonly quieto = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  private rutas: RutaEnCiclo[] = []
  private clave = ''
  private proxima = 0
  private turnos: Turno[] = []
  private aLaVista = true

  constructor(private readonly mapa: MapaLibre) {
    this.svg.setAttribute('aria-hidden', 'true')
    // Encima del lienzo del mapa y debajo de las etiquetas (marcadores del mismo contenedor, después).
    mapa.getCanvas().after(this.svg)
    this.juegos = [new EtiquetasMapa(mapa), new EtiquetasMapa(mapa)]
    mapa.on('move', this.proyectar)
    this.observador = new IntersectionObserver(([e]) => this.ver(!!e?.isIntersecting))
    this.observador.observe(mapa.getContainer())
  }

  /** Empieza a pasar esas rutas; si ya pasan esas mismas, sigue donde va. */
  iniciar(rutas: RutaEnCiclo[]): void {
    const clave = rutas.map((r) => r.clave).join('|')
    if (clave === this.clave && this.turnos.length) return
    this.detener()
    this.clave = clave
    this.rutas = rutas
    this.proxima = 0
    this.siguiente()
  }

  /** Se corta el ciclo y se borra lo dibujado. */
  detener(): void {
    // `quitar` deja otra lista en `turnos`: se recorre la de ahora.
    for (const t of this.turnos) this.quitar(t)
    this.clave = ''
  }

  destruir(): void {
    this.detener()
    this.mapa.off('move', this.proyectar)
    this.observador.disconnect()
    this.svg.remove()
  }

  private siguiente = (): void => {
    const ruta = this.rutas[this.proxima++ % Math.max(1, this.rutas.length)]
    if (!ruta) return
    const libre = this.juegos.find((j) => this.turnos.every((t) => t.etiquetas !== j)) ?? this.juegos[0]
    const turno = this.turno(ruta, libre)
    this.turnos.push(turno)
    if (!this.aLaVista) turno.tl.pause()
  }

  private turno(ruta: RutaEnCiclo, etiquetas: EtiquetasMapa): Turno {
    const grupo = elemento('g', 'mapa-ciclo__ruta')
    const trazos = [elemento('path', 'mapa-ciclo__borde'), elemento('path', 'mapa-ciclo__linea')]
    grupo.append(...trazos)
    const ultima = ruta.paradas.length - 1
    const punta = (i: number) => i === 0 || i === ultima
    const estaciones = ruta.paradas.map((e, i) => ({ e, i })).filter(({ e }) => e.estacion)
    const puntos = estaciones.map(({ i }) => {
      const el = elemento('circle', punta(i) ? 'mapa-ciclo__punta' : 'mapa-ciclo__parada')
      el.setAttribute('r', punta(i) ? '6' : '3.5')
      el.style.opacity = '0'
      grupo.append(el)
      return { i, el }
    })
    this.svg.append(grupo)
    // Los nombres: primero las puntas y luego las paradas repartidas (si chocan, queda el que va antes).
    const nombre = (e: EnclaveMapa, parada: boolean) => ({ clave: String(e.id), en: [e.lat, e.lng] as [number, number], texto: nombreCorto(e.nombre), parada })
    const [puntas, paradas] = [estaciones.filter(({ i }) => punta(i)), estaciones.filter(({ i }) => !punta(i))]
    etiquetas.fijar([...puntas.map(({ e }) => nombre(e, false)), ...repartido(paradas).map(({ e }) => nombre(e, true))])
    const chips = new Map(estaciones.flatMap(({ e, i }) => {
      const c = etiquetas.chip(String(e.id))
      return c ? [[i, c] as const] : []
    }))
    for (const c of chips.values()) c.style.opacity = '0'

    const turno: Turno = { ruta, grupo, trazos, puntos, etiquetas, avance: { f: 0 }, pantalla: [], en: [], tl: gsap.timeline({ onComplete: () => this.quitar(turno) }) }
    this.ubicar(turno)
    const mayor = Math.max(0, ...this.rutas.map((r) => medir(this.enPantalla(r.paradas)).largo))
    const dibujo = this.quieto ? 0 : duracionDibujo(medir(turno.pantalla).largo, mayor)
    const { tl } = turno
    // El origen y su nombre; luego la línea, que devela cada parada (y el destino) al pasar.
    for (const { i, el } of puntos) {
      const chip = chips.get(i)
      const cuando = i === 0 ? 0 : LINEA + dibujo * (turno.en[i] ?? 1)
      tl.fromTo(chip ? [el, chip] : [el], { opacity: 0 }, { opacity: 1, duration: i === 0 ? APARECER : PARADA, ease: 'power1.out' }, cuando)
    }
    tl.to(turno.avance, { f: 1, duration: dibujo, ease: 'none', onUpdate: () => this.pintar(turno) }, LINEA)
    // Medio segundo después de llegar, se desvanece (pronto: antes de que empiece la línea de la siguiente).
    const fin = LINEA + dibujo + (this.quieto ? QUIETA : ESPERA)
    tl.call(this.siguiente, undefined, fin)
    tl.to([grupo, ...chips.values()], { opacity: 0, duration: DESVANECER, ease: 'power2.out' }, fin)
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
    for (const t of this.turnos) this.ubicar(t)
  }

  private quitar(t: Turno): void {
    t.tl.kill()
    t.grupo.remove()
    t.etiquetas.fijar([])
    this.turnos = this.turnos.filter((x) => x !== t)
  }

  /** Fuera de la pantalla no anima (ni gasta batería); al volver, sigue donde iba. */
  private ver(visible: boolean): void {
    this.aLaVista = visible
    for (const t of this.turnos) {
      if (visible) t.tl.resume()
      else t.tl.pause()
    }
  }
}
