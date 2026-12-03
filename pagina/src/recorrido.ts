/**
 * La infografía del recorrido de una salida en la lista (puro): una línea con un
 * bus en cada punta y un punto por parada, espaciados por igual; arriba de cada
 * parada su hora y abajo su nombre, donde quepan. Primero se acomoda lo del cliente
 * (dónde sube y dónde baja) y las puntas del bus: si sus rótulos no caben con el
 * espaciado parejo, el tramo entre ellos se ensancha y los demás se aprietan
 * (parejos por dentro). Las paradas de en medio llevan rótulo mientras quepan,
 * repartidas: la del medio, luego las de cada mitad…
 */

import { diasEntre } from './modelo'

/** "Santa Elena, Flores, Peten" → "Santa Elena": el lugar, sin el municipio ni el departamento. */
export function nombreCorto(nombre: string | null | undefined): string {
  const completo = (nombre ?? '').trim()
  return completo.split(',')[0]!.trim() || completo
}

/** La lista en un orden que reparte: el del medio, luego el del medio de cada mitad… */
export function repartido<T>(lista: readonly T[]): T[] {
  const r: T[] = []
  const pendientes: Array<[number, number]> = [[0, lista.length - 1]]
  for (let k = 0; k < pendientes.length; k++) {
    const [a, b] = pendientes[k]!
    if (a > b) continue
    const m = Math.floor((a + b) / 2)
    r.push(lista[m]!)
    pendientes.push([a, m - 1], [m + 1, b])
  }
  return r
}

/** La hora en Guatemala partida para mostrar el «p. m.» más chico (sin periodo en los idiomas de 24 h). */
export function partesHora(iso: string, region: string): { hora: string; periodo: string } {
  const partes = new Intl.DateTimeFormat(region, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).formatToParts(new Date(iso))
  return {
    hora: partes
      .filter((p) => p.type !== 'dayPeriod')
      .map((p) => p.value)
      .join('')
      .trim(),
    periodo: partes.find((p) => p.type === 'dayPeriod')?.value ?? '',
  }
}

/**
 * Lo que se muestra de la hora de una parada: partida (`partesHora`), si es estimada y
 * cuántos días después (o antes) de `base` —la hora donde sube el cliente— cae. Nula si no se conoce.
 */
export function horaDeParada(p: { hora: string | null; aprox: boolean }, base: string | null, region: string): { hora: string; periodo: string; aprox: boolean; dias: number } | null {
  return p.hora ? { ...partesHora(p.hora, region), aprox: p.aprox, dias: diasEntre(base, p.hora) } : null
}

/** Qué es cada parada para el cliente: donde sube o baja, una punta del bus, de en medio de su viaje o de fuera de él. */
export type Papel = 'cliente' | 'punta' | 'dentro' | 'fuera'

export function papel(i: number, sube: number, baja: number, ultima: number): Papel {
  if (i === sube || i === baja) return 'cliente'
  if (i === 0 || i === ultima) return 'punta'
  return i > sube && i < baja ? 'dentro' : 'fuera'
}

/** Dónde se pega un rótulo a su punto: empieza en él, centrado o termina en él. */
export type Ancla = 'inicio' | 'centro' | 'fin'

export interface Rotulo {
  visible: boolean
  ancla: Ancla
  /** Solo el nombre, sin la hora: una punta del bus cuando entera no cabe. */
  compacto: boolean
  /** Borde izquierdo del rótulo, en px. */
  izquierda: number
  /** Ancho máximo del nombre, cortado con «…» (una punta del bus que ni así cabe); nulo si va entero. */
  recorte: number | null
}

export interface Disposicion {
  /** Centro de cada parada, en px desde la izquierda. */
  x: number[]
  rotulos: Rotulo[]
}

export interface Medidas {
  /** Ancho de la infografía y del bus de cada punta, en px. */
  ancho: number
  bus: number
  /** Ancho del rótulo de cada parada (el mayor entre su hora y su nombre) y el de su nombre solo. */
  rotulos: readonly number[]
  nombres: readonly number[]
  /** Posiciones de las paradas donde sube y baja el cliente. */
  sube: number
  baja: number
  /** Espacio mínimo entre dos rótulos y entre dos puntos seguidos. */
  separacion?: number
  paso?: number
  /** Lo menos que puede medir el nombre recortado de una punta del bus (si no, se esconde). */
  recorteMinimo?: number
}

/** Cuánto pasa de su punto un rótulo anclado al inicio o al fin (en las puntas, hasta el borde del bus). */
const SOBRANTE = 4

function extension(ancla: Ancla, x: number, ancho: number, borde: number): [number, number] {
  if (ancla === 'centro') return [x - ancho / 2, x + ancho / 2]
  return ancla === 'inicio' ? [x - borde, x - borde + ancho] : [x + borde - ancho, x + borde]
}

/**
 * Ancho de cada tramo entre las paradas que mandan: parejo por parada, salvo los que
 * así no alcanzan su mínimo (esos llevan el mínimo y el resto se reparte entre los
 * demás). Si ni los mínimos caben, cada uno en proporción a su mínimo.
 */
function anchosDeTramos(tramos: ReadonlyArray<{ pasos: number; minimo: number }>, total: number): number[] {
  const fijos = new Set<number>()
  for (;;) {
    const resto = total - tramos.reduce((t, s, k) => t + (fijos.has(k) ? s.minimo : 0), 0)
    const pasos = tramos.reduce((t, s, k) => t + (fijos.has(k) ? 0 : s.pasos), 0)
    if (pasos === 0 || resto <= 0) break
    const anchos = tramos.map((s, k) => (fijos.has(k) ? s.minimo : (resto * s.pasos) / pasos))
    const cortos = tramos.map((_, k) => k).filter((k) => !fijos.has(k) && anchos[k]! < tramos[k]!.minimo)
    if (!cortos.length) return anchos
    for (const k of cortos) fijos.add(k)
  }
  const suma = tramos.reduce((t, s) => t + s.minimo, 0)
  return tramos.map((s) => (suma > 0 ? (s.minimo * total) / suma : total / tramos.length))
}

/** Rango de posiciones estrictamente entre `desde` y `hasta`. */
const entre = (desde: number, hasta: number) => Array.from({ length: Math.max(0, hasta - desde - 1) }, (_, k) => desde + 1 + k)

/**
 * Dónde va cada parada y qué rótulos se ven. Mandan, en este orden: donde sube y
 * donde baja el cliente, las puntas del bus (si enteras no caben, solo con el
 * nombre, y si ni así, con el nombre cortado), las paradas de en medio de su viaje
 * y, al final, las de fuera. Si los rótulos que mandan no caben enteros, se hace
 * lugar primero a los del cliente.
 */
export function disponer({ ancho, bus, rotulos, nombres, sube, baja, separacion = 8, paso = 6, recorteMinimo = 48 }: Medidas): Disposicion {
  const n = rotulos.length
  const ultima = n - 1
  const oculto = (): Rotulo => ({ visible: false, ancla: 'centro', compacto: false, izquierda: 0, recorte: null })
  if (n < 2) return { x: rotulos.map(() => ancho / 2), rotulos: rotulos.map((w) => ({ visible: true, ancla: 'centro', compacto: false, izquierda: (ancho - w) / 2, recorte: null })) }

  const borde = (i: number) => (i === 0 || i === ultima ? bus / 2 : SOBRANTE)
  const natural = (i: number): Ancla => (i === 0 ? 'inicio' : i === ultima ? 'fin' : 'centro')
  const delCliente = [...new Set([sube, baja])]
  const claves = [...new Set([0, sube, baja, ultima])].filter((i) => i >= 0 && i <= ultima).sort((a, b) => a - b)
  /** El mínimo de cada tramo entre claves para que sus rótulos (de `anchoDe`) no se toquen. */
  const tramosCon = (anchoDe: (i: number) => number) =>
    claves.slice(1).map((b, k) => {
      const a = claves[k]!
      const derecha = extension(natural(a), 0, anchoDe(a), borde(a))[1]
      const izquierda = extension(natural(b), 0, anchoDe(b), borde(b))[0]
      return { a, b, pasos: b - a, minimo: Math.max(derecha + separacion - izquierda, paso * (b - a)) }
    })
  const total = Math.max(0, ancho - bus)
  // Las puntas del bus: enteras, solo con el nombre, con el nombre cortado y, si ni así, sin rótulo.
  const puntas = [(i: number) => rotulos[i]!, (i: number) => nombres[i]!, (i: number) => Math.min(nombres[i]!, recorteMinimo), () => 0]
  const intentos = puntas.map((punta) => tramosCon((i) => (delCliente.includes(i) ? rotulos[i]! : punta(i))))
  const tramos = intentos.find((t) => t.reduce((s, x) => s + x.minimo, 0) <= total) ?? intentos[0]!
  const anchos = anchosDeTramos(tramos, total)
  const x = new Array<number>(n).fill(0)
  let cursor = bus / 2
  tramos.forEach((t, k) => {
    for (let i = t.a; i <= t.b; i++) x[i] = cursor + (anchos[k]! * (i - t.a)) / t.pasos
    cursor += anchos[k]!
  })

  const puestos: Array<[number, number]> = []
  const libre = ([l, r]: [number, number]) => l >= -0.5 && r <= ancho + 0.5 && puestos.every(([a, b]) => r + separacion <= a || l >= b + separacion)
  const resultado = rotulos.map(oculto)
  /** El rótulo en el primer lugar libre: con cada ancho posible (entero o solo el nombre), en cada ancla. */
  const poner = (i: number, medidas: Array<[number, boolean]>, anclas: Ancla[]) => {
    for (const [w, compacto] of medidas)
      for (const ancla of anclas) {
        const lugar = extension(ancla, x[i]!, w, borde(i))
        if (!libre(lugar)) continue
        puestos.push(lugar)
        resultado[i] = { visible: true, ancla, compacto, izquierda: lugar[0], recorte: null }
        return true
      }
    return false
  }
  /** Una punta del bus con su nombre cortado: lo que quede entre el borde y el rótulo más cercano. */
  const recortar = (i: number) => {
    const libreHasta = i === 0 ? Math.min(ancho, ...puestos.map(([a]) => a)) - separacion : ancho - (Math.max(0, ...puestos.map(([, b]) => b)) + separacion)
    if (libreHasta < recorteMinimo) return
    const lugar: [number, number] = i === 0 ? [0, libreHasta] : [ancho - libreHasta, ancho]
    puestos.push(lugar)
    resultado[i] = { visible: true, ancla: natural(i), compacto: true, izquierda: lugar[0], recorte: libreHasta }
  }
  for (const i of delCliente) poner(i, [[rotulos[i]!, false]], i === 0 || i === ultima ? [natural(i)] : ['centro', 'inicio', 'fin'])
  for (const i of [0, ultima]) if (!delCliente.includes(i) && !poner(i, [[rotulos[i]!, false], [nombres[i]!, true]], [natural(i)])) recortar(i)
  for (const i of repartido(entre(sube, baja))) poner(i, [[rotulos[i]!, false]], ['centro'])
  for (const i of repartido([...entre(0, sube), ...entre(baja, ultima)])) poner(i, [[rotulos[i]!, false]], ['centro'])
  return { x, rotulos: resultado }
}
