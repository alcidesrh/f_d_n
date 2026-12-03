/**
 * Qué dibuja el mapa del inicio (puro). Sin búsqueda: la red de rutas como una
 * sola línea, cada tramo entre dos enclaves una vez aunque lo recorran varias
 * rutas (da idea del área que cubre el servicio), con un punto donde empieza y
 * termina cada ruta. Con origen: los caminos que salen de ahí. Con origen y
 * destino: solo la parte del viaje de cada ruta que lo hace; cada camino distinto
 * es una opción. Cada camino lleva su color; de puntos, solo sus extremos.
 */
import type { LatLng } from '@/shared/mapa/geo'

/** Enclave con ubicación; `estacion` = se dibuja como punto (los inactivos solo dan forma a la línea). */
export interface EnclaveMapa {
  id: number
  nombre: string
  lat: number
  lng: number
  estacion: boolean
}

/** Parada de una ruta, en orden: enclave, se puede subir, se puede bajar. */
export interface ParadaMapa {
  e: number
  s: boolean
  b: boolean
}

export interface RutaMapa {
  id: number
  nombre: string
  paradas: ParadaMapa[]
}

/** `GET /api/publico/rutas` */
export interface DatosMapa {
  enclaves: EnclaveMapa[]
  rutas: RutaMapa[]
}

/** Colores de los caminos (se repiten si hay más): distintos entre sí y legibles sobre el mapa claro. */
export const COLORES = ['#ea580c', '#2563eb', '#16a34a', '#9333ea', '#db2777', '#0d9488', '#ca8a04', '#dc2626', '#4f46e5', '#0891b2']

/** Un camino por enclaves (ids en orden), con su color y sus líneas. */
export interface Camino {
  clave: string
  enclaves: number[]
  color: string
  lineas: LatLng[][]
}

/** Un camino que sirve para el viaje elegido. */
export interface Opcion extends Camino {
  /** Un enclave por el que pasa y otras opciones no (para distinguirla); nulo si no hay uno. */
  via: string | null
  /** Enclaves donde para entre los dos extremos (los activos). */
  paradas: number
}

export interface Vista {
  /** Tramos únicos de la red completa (fondo). */
  red: LatLng[][]
  /** Los caminos de lo elegido, cada uno con su color; vacío sin búsqueda. */
  caminos: Camino[]
  /** Enclaves que se dibujan como punto: los extremos de las rutas o de los caminos. */
  puntos: EnclaveMapa[]
  /** Los que llevan etiqueta fija: el origen y el final de cada camino. */
  extremos: EnclaveMapa[]
  /** Caminos que sirven para el viaje (solo con origen y destino). */
  opciones: Opcion[]
  /** Con origen y destino, ninguna ruta los une. */
  sinRutas: boolean
}

/** Los tramos [a, b] de los caminos, cada uno una vez sin importar el sentido. */
export function tramosUnicos(caminos: number[][]): Array<[number, number]> {
  const vistos = new Set<string>()
  const tramos: Array<[number, number]> = []
  for (const camino of caminos) {
    for (let i = 1; i < camino.length; i++) {
      const a = camino[i - 1]!
      const b = camino[i]!
      if (a === b) continue
      const clave = a < b ? `${a}-${b}` : `${b}-${a}`
      if (vistos.has(clave)) continue
      vistos.add(clave)
      tramos.push([a, b])
    }
  }
  return tramos
}

/** Distancia aproximada en km (equirrectangular: de sobra para comparar tramos dentro del país). */
function km(a: EnclaveMapa, b: EnclaveMapa): number {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180))
  const y = b.lat - a.lat
  return Math.hypot(x, y) * 111.32
}

/**
 * Quita los atajos de la red: un tramo que une dos enclaves por los que ya pasa
 * otro camino de la red casi igual de corto (hasta `holgura` veces su largo). Son
 * rutas que no paran en los enclaves de en medio; dibujados, cruzan el mapa con
 * líneas que no aportan. Se prueban del más largo al más corto.
 */
export function sinAtajos(tramos: Array<[number, number]>, porId: Map<number, EnclaveMapa>, holgura = 1.25): Array<[number, number]> {
  const largo = (t: [number, number]) => km(porId.get(t[0])!, porId.get(t[1])!)
  const vecinos = new Map<number, Map<number, number>>()
  const unir = (a: number, b: number, d: number) => {
    if (!vecinos.has(a)) vecinos.set(a, new Map())
    vecinos.get(a)!.set(b, d)
  }
  for (const t of tramos) {
    const d = largo(t)
    unir(t[0], t[1], d)
    unir(t[1], t[0], d)
  }
  /** Camino más corto de a a b sin pasar del tope (Dijkstra simple: la red tiene pocos cientos de tramos). */
  const otroCamino = (a: number, b: number, tope: number): boolean => {
    const dist = new Map<number, number>([[a, 0]])
    const pendientes = new Set<number>([a])
    while (pendientes.size) {
      let actual = -1
      let menor = Infinity
      for (const n of pendientes) if (dist.get(n)! < menor) [actual, menor] = [n, dist.get(n)!]
      pendientes.delete(actual)
      if (actual === b) return true
      for (const [n, d] of vecinos.get(actual) ?? []) {
        const nueva = menor + d
        if (nueva > tope || nueva >= (dist.get(n) ?? Infinity)) continue
        dist.set(n, nueva)
        pendientes.add(n)
      }
    }
    return false
  }
  const quedan = new Set(tramos)
  for (const t of [...tramos].sort((x, y) => largo(y) - largo(x))) {
    const d = vecinos.get(t[0])!.get(t[1])!
    vecinos.get(t[0])!.delete(t[1])
    vecinos.get(t[1])!.delete(t[0])
    if (otroCamino(t[0], t[1], d * holgura)) quedan.delete(t)
    else {
      unir(t[0], t[1], d)
      unir(t[1], t[0], d)
    }
  }
  return tramos.filter((t) => quedan.has(t))
}

/** Los tramos unidos en líneas: cada tramo que sigue al anterior alarga la misma línea (menos geometrías). */
function lineasDe(tramos: Array<[number, number]>, porId: Map<number, EnclaveMapa>): LatLng[][] {
  const lineas: number[][] = []
  for (const [a, b] of tramos) {
    const ultima = lineas.at(-1)
    if (ultima && ultima.at(-1) === a) ultima.push(b)
    else lineas.push([a, b])
  }
  return lineas.map((l) => l.map((id) => porId.get(id)!).map((e) => [e.lat, e.lng] as LatLng))
}

/**
 * El enclave que mejor distingue la opción: de los de en medio (que se dibujan como
 * punto), el que menos otras opciones tocan; nulo si todos los tocan todas.
 */
function viaDe(o: Opcion, todas: Opcion[], estaciones: (ids: Iterable<number>) => EnclaveMapa[]): string | null {
  const otras = todas.filter((x) => x !== o).map((x) => new Set(x.enclaves))
  let mejor: EnclaveMapa | null = null
  let menos = otras.length
  for (const e of estaciones(o.enclaves.slice(1, -1))) {
    const cuantas = otras.filter((x) => x.has(e.id)).length
    if (cuantas < menos) [mejor, menos] = [e, cuantas]
  }
  return mejor?.nombre ?? null
}

/** La parte de la ruta desde el origen (donde se sube) hasta el destino (donde se baja); nula si no lo hace. */
export function tramoDeRuta(ruta: RutaMapa, origen: number, destino: number | null): number[] | null {
  const i = ruta.paradas.findIndex((p) => p.e === origen && p.s)
  if (i < 0) return null
  if (destino === null) {
    // Solo con origen: hasta la última parada donde se puede bajar.
    let fin = -1
    for (let k = ruta.paradas.length - 1; k > i; k--) if (ruta.paradas[k]!.b) { fin = k; break }
    return fin < 0 ? null : ruta.paradas.slice(i, fin + 1).map((p) => p.e)
  }
  const j = ruta.paradas.findIndex((p, k) => k > i && p.e === destino && p.b)
  return j < 0 ? null : ruta.paradas.slice(i, j + 1).map((p) => p.e)
}

/** Quita los caminos repetidos y los que son el principio de otro (todos salen del mismo origen). */
export function maximos(caminos: number[][]): number[][] {
  const unicos = [...new Map(caminos.map((c) => [c.join('-'), c])).values()]
  return unicos.filter((c) => !unicos.some((d) => d !== c && d.length > c.length && c.every((id, k) => d[k] === id)))
}

export function vista(datos: DatosMapa, origen: number | null, destino: number | null): Vista {
  const porId = new Map(datos.enclaves.map((e) => [e.id, e]))
  const caminoDe = (r: RutaMapa) => r.paradas.map((p) => p.e).filter((id) => porId.has(id))
  const todos = datos.rutas.map(caminoDe)
  const red = lineasDe(sinAtajos(tramosUnicos(todos), porId), porId)
  const estaciones = (ids: Iterable<number>) => [...new Set(ids)].map((id) => porId.get(id)).filter((e): e is EnclaveMapa => !!e?.estacion)
  const camino = (enclaves: number[], i: number): Camino => ({
    clave: enclaves.join('-'),
    enclaves,
    color: COLORES[i % COLORES.length]!,
    lineas: lineasDe(tramosUnicos([enclaves]), porId),
  })

  if (origen === null || !porId.has(origen)) {
    const puntas = todos.flatMap((c) => [c[0]!, c.at(-1)!])
    return { red, caminos: [], puntos: estaciones(puntas), extremos: [], opciones: [], sinRutas: false }
  }

  const destinoUbicado = destino !== null && porId.has(destino) ? destino : null
  const tramos = datos.rutas.map((r) => tramoDeRuta(r, origen, destinoUbicado)).filter((c): c is number[] => c !== null)

  if (destinoUbicado === null) {
    // Solo con origen: un camino por destino final (los que llegan a medio camino de otro ya se ven en él).
    const caminos = maximos(tramos)
      .sort((a, b) => b.length - a.length)
      .map(camino)
    const finales = estaciones(caminos.map((c) => c.enclaves.at(-1)!))
    const salida = porId.get(origen)!
    return { red, caminos, puntos: [salida, ...finales], extremos: [salida, ...finales], opciones: [], sinRutas: false }
  }

  // Varias rutas hacen el mismo camino (ida y vuelta con otro nombre, empresas que se alternan): una opción por camino.
  const opciones: Opcion[] = [...new Map(tramos.map((c) => [c.join('-'), c])).values()]
    .sort((a, b) => a.length - b.length)
    .map((c, i) => ({ ...camino(c, i), via: null, paradas: estaciones(c.slice(1, -1)).length }))
  for (const o of opciones) o.via = viaDe(o, opciones, estaciones)
  const extremos = [porId.get(origen)!, porId.get(destinoUbicado)!]

  return { red, caminos: opciones, puntos: extremos, extremos, opciones, sinRutas: opciones.length === 0 }
}
