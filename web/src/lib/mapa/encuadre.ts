/**
 * El tamaño y la vista inicial de un mapa que debe mostrar una caja entera
 * (el país) sin recortarla: con el ancho del contenedor se calcula el alto que
 * le corresponde en Mercator y el zoom que la encaja con un margen (puro).
 */

/** Caja [[oeste, sur], [este, norte]] en grados. */
export type Caja = [[number, number], [number, number]]

/** Guatemala completa, de la frontera con México al Pacífico y al Caribe. */
export const GUATEMALA: Caja = [
  [-92.24, 13.73],
  [-88.22, 17.82],
]

/** MapLibre dibuja el mundo en teselas de 512 px. */
const TESELA = 512

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
const latDeMercator = (y: number) => (360 / Math.PI) * Math.atan(Math.exp(y)) - 90

/** Alto entre ancho de la caja tal como se ve en el mapa. */
export function proporcion([[oeste, sur], [este, norte]]: Caja): number {
  return (mercatorY(norte) - mercatorY(sur)) / (((este - oeste) * Math.PI) / 180)
}

/**
 * El alto (px) para un mapa de `ancho` px que muestra la caja entera con `margen` px
 * por lado, sin pasar de `maximo` (lo que cabe en la ventana) ni bajar de `minimo`.
 */
export function altoDelMapa(ancho: number, caja: Caja, { margen = 16, minimo = 0, maximo = Infinity }: { margen?: number; minimo?: number; maximo?: number } = {}): number {
  const alto = Math.max(0, ancho - 2 * margen) * proporcion(caja) + 2 * margen
  return Math.round(Math.max(minimo, Math.min(maximo, alto)))
}

/** Centro [lng, lat] y zoom con los que la caja cabe entera en `ancho` × `alto` px. */
export function vistaDeCaja(ancho: number, alto: number, caja: Caja, margen = 16): { centro: [number, number]; zoom: number } {
  const [[oeste, sur], [este, norte]] = caja
  const yS = mercatorY(sur)
  const yN = mercatorY(norte)
  const libreX = Math.max(1, ancho - 2 * margen)
  const libreY = Math.max(1, alto - 2 * margen)
  const porX = (libreX * 360) / ((este - oeste) * TESELA)
  const porY = (libreY * 2 * Math.PI) / ((yN - yS) * TESELA)
  return { centro: [(oeste + este) / 2, latDeMercator((yS + yN) / 2)], zoom: Math.log2(Math.min(porX, porY)) }
}
