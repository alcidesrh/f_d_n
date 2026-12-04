/**
 * Encuadre con el mapa girado (puro). Lo dibujado en diagonal (las rutas del suroeste
 * al noreste del país) deja vacías dos esquinas de un mapa ancho y bajo: girado, cabe
 * más grande. `fitBounds` de MapLibre gira la caja de latitud y longitud, no los
 * puntos, y girado encuadra peor que derecho: aquí se giran los puntos. Los chips con
 * el nombre de un punto (`Etiquetas`, a su derecha) también caben: no se salen del mapa.
 */
import type { LatLng } from './geo'

/** Web Mercator en unidades del mundo a zoom 0 (512 px de lado, como MapLibre). */
const MUNDO = 512
const aMercator = ([lat, lng]: LatLng): [number, number] => [((lng + 180) / 360) * MUNDO, ((180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360) * MUNDO]
const deMercator = ([x, y]: [number, number]): LatLng => [(360 / Math.PI) * Math.atan(Math.exp(((180 - (y / MUNDO) * 360) * Math.PI) / 180)) - 90, (x / MUNDO) * 360 - 180]

/** Px entre un punto y su chip (el `offset` de `Etiquetas`) y lo menos que queda entre el chip y el borde. */
const SEPARACION = 8
const BORDE = 4

export interface Encuadre {
  centro: LatLng
  zoom: number
  /** Grados como el `bearing` de MapLibre: negativo, el mapa girado en el sentido del reloj. */
  giro: number
}

/** El chip con el nombre de un punto, a su derecha: `ancho` px. */
export interface Rotulo {
  en: LatLng
  ancho: number
}

export interface OpcionesEncuadre {
  maxZoom?: number
  /** Chips que deben caber; cuentan los de lo encuadrado (dentro de su caja), los demás son de otra cosa. */
  rotulos?: readonly Rotulo[]
}

/**
 * Centro y zoom (hasta `maxZoom`) para que los puntos quepan con el mapa girado `giro`
 * grados, a `margen` px de los bordes, y sus chips a la derecha sin salirse.
 */
export function encuadreGirado(puntos: readonly LatLng[], ancho: number, alto: number, margen: number, giro: number, { maxZoom = 10, rotulos = [] }: OpcionesEncuadre = {}): Encuadre | null {
  if (!puntos.length) return null
  const a = (-giro * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const girar = (p: LatLng): [number, number] => {
    const [x, y] = aMercator(p)
    return [x * c - y * s, x * s + y * c]
  }
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of puntos) {
    const [gx, gy] = girar(p)
    ;[x0, x1, y0, y1] = [Math.min(x0, gx), Math.max(x1, gx), Math.min(y0, gy), Math.max(y1, gy)]
  }
  const casi = 1e-9
  const chips = rotulos.map((r) => ({ g: girar(r.en), ancho: r.ancho })).filter(({ g: [gx, gy] }) => gx >= x0 - casi && gx <= x1 + casi && gy >= y0 - casi && gy <= y1 + casi)
  let escala = Math.min((ancho - 2 * margen) / Math.max(x1 - x0, casi), (alto - 2 * margen) / Math.max(y1 - y0, casi))
  // Con lo de más a la izquierda en su margen, a cada chip le quedan `sobra` px a la derecha de lo de más a la izquierda.
  for (const { g, ancho: w } of chips) {
    const sobra = ancho - BORDE - margen - SEPARACION - w
    if (g[0] - x0 > casi && sobra > 0) escala = Math.min(escala, sobra / (g[0] - x0))
  }
  const zoom = Math.min(maxZoom, Math.log2(escala))
  const e = 2 ** zoom
  // A lo ancho, tanto libre a la izquierda (hasta el margen) como a la derecha (hasta el margen o, los chips, hasta el borde).
  const derecha = Math.min(ancho - margen - e * x1, ...chips.map(({ g, ancho: w }) => ancho - BORDE - e * g[0] - SEPARACION - w))
  const t = (derecha + margen - e * x0) / 2
  // El centro de lo girado, de vuelta sin girar.
  const [gx, gy] = [(ancho / 2 - t) / e, (y0 + y1) / 2]
  return { centro: deMercator([gx * c + gy * s, -gx * s + gy * c]), zoom, giro }
}

/**
 * El encuadre con el giro (hasta `maximo` grados a cada lado) en que los puntos se ven
 * más grandes; derecho si girados no ganan al menos `ganancia` niveles de zoom (lo que
 * ya cabe en `maxZoom` tampoco gana: queda derecho).
 */
export function mejorEncuadre(puntos: readonly LatLng[], ancho: number, alto: number, margen: number, { maximo = 45, ganancia = 0.15, ...opciones }: OpcionesEncuadre & { maximo?: number; ganancia?: number } = {}): Encuadre | null {
  const derecho = encuadreGirado(puntos, ancho, alto, margen, 0, opciones)
  if (!derecho) return null
  let mejor = derecho
  for (let giro = -maximo; giro <= maximo; giro++) {
    const e = encuadreGirado(puntos, ancho, alto, margen, giro, opciones)!
    if (e.zoom > mejor.zoom + 1e-6 || (Math.abs(e.zoom - mejor.zoom) < 1e-6 && Math.abs(giro) < Math.abs(mejor.giro))) mejor = e
  }
  return mejor.zoom - derecho.zoom >= ganancia ? mejor : derecho
}

/** Dónde queda `p` (px desde la esquina de arriba a la izquierda) en un mapa de `ancho`×`alto` con ese encuadre, como `project` de MapLibre. */
export function aPantalla({ centro, zoom, giro }: Encuadre, p: LatLng, ancho: number, alto: number): [number, number] {
  const a = (-giro * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const [px, py] = aMercator(p)
  const [cx, cy] = aMercator(centro)
  const [dx, dy] = [(px - cx) * 2 ** zoom, (py - cy) * 2 ** zoom]
  return [ancho / 2 + dx * c - dy * s, alto / 2 + dx * s + dy * c]
}
