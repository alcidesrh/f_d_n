/**
 * Qué dibuja el mapa del inicio (puro). Sin búsqueda: las rutas con salidas en lo
 * que queda del día, cada una con su color y el nombre de sus puntas (la ida y la
 * vuelta, una vez); si ya no queda ninguna, la red como una sola línea discontinua,
 * que da idea del área que cubre el servicio. Con origen: los caminos que salen de
 * ahí. Con origen y destino: la trayectoria del viaje una sola vez, aunque la hagan
 * varias rutas, con el nombre de sus paradas.
 */
import type { LatLng } from '@/shared/mapa/geo'
import { repartido } from './recorrido'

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
  /** Rutas con alguna salida que aún no sale hoy (una respuesta guardada de antes no lo trae). */
  hoy?: number[]
}

/** Colores de los caminos (se repiten si hay más): distintos entre sí y legibles sobre el mapa claro. */
export const COLORES = ['#ea580c', '#2563eb', '#16a34a', '#9333ea', '#db2777', '#0d9488', '#ca8a04', '#dc2626', '#4f46e5', '#0891b2']

/** Las rutas, siempre del azul de la marca y discontinuas; al pasar por una, se ve sola. */
export const AZUL = '#1d4ed8'

/** Un camino por enclaves (ids en orden) con su color, su carril y sus líneas. */
export interface Camino {
  clave: string
  enclaves: number[]
  color: string
  /** Dónde va cuando comparte carretera con otros: 0 al centro, luego a uno y otro lado. */
  carril: number
  /** La ruta (`Origen → Destino`) para el globo al pasar el puntero; nulo si no hace falta. */
  nombre: string | null
  lineas: LatLng[][]
}

export interface Vista {
  /** Tramos únicos de la red completa (de fondo); vacía con las rutas de hoy. */
  red: LatLng[][]
  caminos: Camino[]
  /** Enclaves que se dibujan como punto. */
  puntos: EnclaveMapa[]
  /** Etiquetas principales (las puntas), en orden de prioridad. */
  extremos: EnclaveMapa[]
  /** Etiquetas de las paradas de en medio del viaje elegido, en orden de prioridad (repartidas). */
  intermedios: EnclaveMapa[]
  /** Sin búsqueda: se ven las rutas de hoy (no la red). */
  hoy: boolean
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

/** Largo de un camino en km. */
function largo(camino: number[], porId: Map<number, EnclaveMapa>): number {
  let total = 0
  for (let i = 1; i < camino.length; i++) total += km(porId.get(camino[i - 1]!)!, porId.get(camino[i]!)!)
  return total
}

/**
 * Quita los atajos de la red: un tramo que une dos enclaves por los que ya pasa
 * otro camino de la red casi igual de corto (hasta `holgura` veces su largo). Son
 * rutas que no paran en los enclaves de en medio; dibujados, cruzan el mapa con
 * líneas que no aportan. Se prueban del más largo al más corto.
 */
export function sinAtajos(tramos: Array<[number, number]>, porId: Map<number, EnclaveMapa>, holgura = 1.25): Array<[number, number]> {
  const largoDe = (t: [number, number]) => km(porId.get(t[0])!, porId.get(t[1])!)
  const vecinos = new Map<number, Map<number, number>>()
  const unir = (a: number, b: number, d: number) => {
    if (!vecinos.has(a)) vecinos.set(a, new Map())
    vecinos.get(a)!.set(b, d)
  }
  for (const t of tramos) {
    const d = largoDe(t)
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
  for (const t of [...tramos].sort((x, y) => largoDe(y) - largoDe(x))) {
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

/**
 * Quita de un camino las paradas que lo hacen ir lejos y volver: un enclave con la
 * ubicación o el orden equivocados en los datos (dibujado, una punta que cruza el
 * país). Una de en medio sale si el rodeo por ella pasa de `veces` el tramo directo
 * y de `minimo` km de más; primero la peor. Las puntas quedan. Solo para dibujar.
 */
export function sinPicos(camino: number[], porId: Map<number, EnclaveMapa>, veces = 2.5, minimo = 60): number[] {
  const c = [...camino]
  for (;;) {
    let peor = -1
    let exceso = 0
    for (let i = 1; i < c.length - 1; i++) {
      const [a, x, b] = [porId.get(c[i - 1]!)!, porId.get(c[i]!)!, porId.get(c[i + 1]!)!]
      const directo = km(a, b)
      const rodeo = km(a, x) + km(x, b)
      if (rodeo - directo > Math.max(minimo, exceso) && rodeo > veces * directo) [peor, exceso] = [i, rodeo - directo]
    }
    if (peor < 0) return c
    c.splice(peor, 1)
  }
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

/**
 * Color y carril de cada camino. Dos que comparten carretera (dos enclaves o más) no
 * repiten color mientras alcancen los de `COLORES` y van en carriles distintos, para
 * que se vean los dos; de los colores libres, el menos usado en todo el mapa. Se
 * reparten del camino más largo al más corto.
 */
export function colorear(caminos: number[][]): Array<{ color: string; carril: number }> {
  const conjuntos = caminos.map((c) => new Set(c))
  const comparten = (a: number, b: number) => {
    let n = 0
    for (const id of conjuntos[a]!) if (conjuntos[b]!.has(id) && ++n >= 2) return true
    return false
  }
  const usos = COLORES.map(() => 0)
  const hechos: Array<{ color: number; carril: number }> = []
  const orden = caminos.map((_, i) => i).sort((a, b) => caminos[b]!.length - caminos[a]!.length || a - b)
  for (const i of orden) {
    const vecinos = orden.filter((j) => hechos[j] && comparten(i, j)).map((j) => hechos[j]!)
    const ocupados = new Set(vecinos.map((v) => v.color))
    const libres = usos.map((_, k) => k).filter((k) => !ocupados.has(k))
    const color = (libres.length ? libres : usos.map((_, k) => k)).reduce((m, k) => (usos[k]! < usos[m]! ? k : m))
    usos[color] = usos[color]! + 1
    const carriles = new Set(vecinos.map((v) => v.carril))
    let carril = 0
    while (carriles.has(carril)) carril++
    hechos[i] = { color, carril }
  }
  return hechos.map((h) => ({ color: COLORES[h.color]!, carril: h.carril }))
}

/**
 * La trayectoria de un viaje entre los caminos de las rutas que lo hacen (uno por
 * ruta: se repiten): el que mejor coincide con todos. Cada parada de en medio suma
 * por cada ruta que para ahí y resta por cada una que no; a igual puntaje, el que
 * hacen más rutas y luego el más corto. Así queda el camino de la mayoría aunque
 * alguna ruta tenga sus paradas en otro orden (que dibujado va y vuelve).
 */
export function trayectoria(caminos: number[][], porId: Map<number, EnclaveMapa>): number[] | null {
  const rutas = caminos.length
  const frecuencia = new Map<number, number>()
  for (const c of caminos) for (const id of new Set(c.slice(1, -1))) frecuencia.set(id, (frecuencia.get(id) ?? 0) + 1)
  const opciones = new Map<string, { camino: number[]; rutas: number }>()
  for (const c of caminos) {
    const clave = c.join('-')
    const o = opciones.get(clave)
    if (o) o.rutas++
    else opciones.set(clave, { camino: c, rutas: 1 })
  }
  const puntaje = (c: number[]) => [...new Set(c.slice(1, -1))].reduce((t, id) => t + 2 * (frecuencia.get(id) ?? 0) - rutas, 0)
  const mejor = [...opciones.values()]
    .map((o) => ({ ...o, puntaje: puntaje(o.camino), largo: largo(o.camino, porId) }))
    .sort((a, b) => b.puntaje - a.puntaje || b.rutas - a.rutas || a.largo - b.largo)[0]
  return mejor?.camino ?? null
}

/**
 * Las rutas con salidas hoy, una vez por par de puntas (la ida y la vuelta, o dos
 * empresas en la misma, son la misma línea: queda la de más paradas), cada una
 * desde la punta más cercana al centro de la red (donde empiezan o terminan más):
 * así las que comparten carretera van en el mismo sentido y sus carriles no se cruzan.
 */
function rutasDeHoy(datos: DatosMapa, caminoDe: (r: RutaMapa) => number[], porId: Map<number, EnclaveMapa>): Array<{ enclaves: number[]; nombre: string }> {
  const hoy = new Set(datos.hoy ?? [])
  const porPuntas = new Map<string, { enclaves: number[]; sentidos: Set<string> }>()
  for (const r of datos.rutas) {
    const c = hoy.has(r.id) ? caminoDe(r) : []
    if (c.length < 2) continue
    const [a, b] = [c[0]!, c.at(-1)!]
    const clave = a < b ? `${a}-${b}` : `${b}-${a}`
    const previo = porPuntas.get(clave)
    if (!previo) porPuntas.set(clave, { enclaves: c, sentidos: new Set([`${a}-${b}`]) })
    else {
      previo.sentidos.add(`${a}-${b}`)
      if (c.length > previo.enclaves.length) previo.enclaves = c
    }
  }
  const veces = new Map<number, number>()
  for (const { enclaves: c } of porPuntas.values()) for (const id of [c[0]!, c.at(-1)!]) veces.set(id, (veces.get(id) ?? 0) + 1)
  const centro = porId.get([...veces.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -1)
  return [...porPuntas.values()].map(({ enclaves, sentidos }) => {
    const [a, b] = [porId.get(enclaves[0]!)!, porId.get(enclaves.at(-1)!)!]
    const nombre = sentidos.size > 1 ? `${a.nombre} ⇄ ${b.nombre}` : `${a.nombre} → ${b.nombre}`
    const alReves = centro !== undefined && km(centro, b) < km(centro, a)
    return { enclaves: alReves ? [...enclaves].reverse() : enclaves, nombre }
  })
}

export function vista(datos: DatosMapa, origen: number | null, destino: number | null): Vista {
  const porId = new Map(datos.enclaves.map((e) => [e.id, e]))
  const caminoDe = (r: RutaMapa) =>
    sinPicos(
      r.paradas.map((p) => p.e).filter((id) => porId.has(id)),
      porId,
    )
  const todos = datos.rutas.map(caminoDe)
  const estaciones = (ids: Iterable<number>) => [...new Set(ids)].map((id) => porId.get(id)).filter((e): e is EnclaveMapa => !!e?.estacion)
  const lineas = (enclaves: number[]) => lineasDe(tramosUnicos([enclaves]), porId)
  /** Las puntas de los caminos, primero las que tocan más. */
  const puntasDe = (caminos: Camino[]) => {
    const veces = new Map<number, number>()
    for (const c of caminos) for (const id of new Set([c.enclaves[0]!, c.enclaves.at(-1)!])) veces.set(id, (veces.get(id) ?? 0) + 1)
    return estaciones([...veces.keys()].sort((a, b) => veces.get(b)! - veces.get(a)! || a - b))
  }
  const red = () => lineasDe(sinAtajos(tramosUnicos(todos), porId), porId)
  const coloreados = (lista: Array<{ enclaves: number[]; nombre: string | null }>): Camino[] => {
    const colores = colorear(lista.map((c) => c.enclaves))
    return lista.map((c, i) => ({ clave: c.enclaves.join('-'), enclaves: c.enclaves, ...colores[i]!, nombre: c.nombre, lineas: lineas(c.enclaves) }))
  }
  const nada = { caminos: [], puntos: [], extremos: [], intermedios: [], hoy: false, sinRutas: false }

  if (origen === null || !porId.has(origen)) {
    const deHoy = rutasDeHoy(datos, caminoDe, porId)
    if (deHoy.length) {
      const caminos = coloreados(deHoy).map((c) => ({ ...c, color: AZUL }))
      const puntas = puntasDe(caminos)
      return { ...nada, red: [], caminos, puntos: puntas, extremos: puntas, hoy: true }
    }
    return { ...nada, red: red(), puntos: estaciones(todos.flatMap((c) => [c[0]!, c.at(-1)!])) }
  }

  const salida = porId.get(origen)!
  const destinoUbicado = destino !== null && porId.has(destino) ? destino : null
  const tramos = datos.rutas
    .map((r) => tramoDeRuta(r, origen, destinoUbicado))
    .filter((c): c is number[] => c !== null)
    .map((c) =>
      sinPicos(
        c.filter((id) => porId.has(id)),
        porId,
      ),
    )

  if (destinoUbicado === null) {
    // Solo con origen: un camino por destino final (los que llegan a medio camino de otro ya se ven en él).
    const lista = coloreados(
      maximos(tramos)
        .sort((a, b) => b.length - a.length)
        .map((c) => ({ enclaves: c, nombre: `${salida.nombre} → ${porId.get(c.at(-1)!)!.nombre}` })),
    )
    const caminos = lista.map((c) => ({ ...c, color: AZUL }))
    const extremos = [salida, ...estaciones(caminos.map((c) => c.enclaves.at(-1)!))]
    return { ...nada, red: red(), caminos, puntos: extremos, extremos }
  }

  const llegada = porId.get(destinoUbicado)!
  const elegido = trayectoria(tramos, porId)
  if (!elegido) return { ...nada, red: red(), puntos: [salida, llegada], extremos: [salida, llegada], sinRutas: true }
  return {
    ...nada,
    red: red(),
    caminos: [{ clave: elegido.join('-'), enclaves: elegido, color: AZUL, carril: 0, nombre: null, lineas: lineas(elegido) }],
    puntos: estaciones(elegido),
    extremos: [salida, llegada],
    intermedios: repartido(estaciones(elegido.slice(1, -1))),
  }
}

/** Rectángulo en píxeles: izquierda, arriba, ancho, alto. */
export type Caja = readonly [number, number, number, number]

/**
 * Dónde va cada etiqueta del mapa para que no se pisen: en orden de prioridad, en el
 * primero de sus lugares posibles (a la derecha del punto, a la izquierda…) que no
 * toque a las ya puestas (ni a las `ocupadas`: los botones del mapa) ni se salga del mapa. -1: no cabe en ninguno (se esconde).
 */
export function sinChoques(lugares: ReadonlyArray<readonly Caja[]>, mapa: Caja, margen = 2, ocupadas: readonly Caja[] = []): number[] {
  const puestas: Caja[] = [...ocupadas]
  const dentro = ([x, y, w, h]: Caja) => x >= mapa[0] && y >= mapa[1] && x + w <= mapa[0] + mapa[2] && y + h <= mapa[1] + mapa[3]
  const choca = ([x, y, w, h]: Caja) => puestas.some(([a, b, c, d]) => x < a + c + margen && a < x + w + margen && y < b + d + margen && b < y + h + margen)
  return lugares.map((opciones) => {
    const k = opciones.findIndex((c) => dentro(c) && !choca(c))
    if (k >= 0) puestas.push(opciones[k]!)
    return k
  })
}

/** Web Mercator en unidades del mundo a zoom 0 (512 px de lado, como MapLibre). */
const MUNDO = 512
const aMercator = ([lat, lng]: LatLng): [number, number] => [((lng + 180) / 360) * MUNDO, ((180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360) * MUNDO]
const deMercator = ([x, y]: [number, number]): LatLng => [(360 / Math.PI) * Math.atan(Math.exp(((180 - (y / MUNDO) * 360) * Math.PI) / 180)) - 90, (x / MUNDO) * 360 - 180]

export interface Encuadre {
  centro: LatLng
  zoom: number
  /** Grados como el `bearing` de MapLibre: negativo, el mapa girado en el sentido del reloj. */
  giro: number
}

/**
 * Centro y zoom para que los puntos quepan con el mapa girado `giro` grados (con
 * `margen` px). `fitBounds` de MapLibre gira la caja de latitud y longitud, no los
 * puntos: girado encuadra peor que derecho.
 */
export function encuadreGirado(puntos: readonly LatLng[], ancho: number, alto: number, margen: number, giro: number, maxZoom = 10): Encuadre | null {
  if (!puntos.length) return null
  const a = (-giro * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of puntos) {
    const [x, y] = aMercator(p)
    const [gx, gy] = [x * c - y * s, x * s + y * c]
    ;[x0, x1, y0, y1] = [Math.min(x0, gx), Math.max(x1, gx), Math.min(y0, gy), Math.max(y1, gy)]
  }
  const escala = Math.min((ancho - 2 * margen) / Math.max(x1 - x0, 1e-9), (alto - 2 * margen) / Math.max(y1 - y0, 1e-9))
  // El centro de la caja girada, de vuelta sin girar.
  const [gx, gy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  return { centro: deMercator([gx * c + gy * s, -gx * s + gy * c]), zoom: Math.min(maxZoom, Math.log2(escala)), giro }
}

/**
 * El encuadre con el giro (hasta `maximo` grados a cada lado) en que los puntos
 * se ven más grandes; derecho si girado no ganan al menos `ganancia` niveles de zoom.
 */
export function mejorEncuadre(puntos: readonly LatLng[], ancho: number, alto: number, margen: number, { maximo = 45, ganancia = 0.15 } = {}): Encuadre | null {
  const derecho = encuadreGirado(puntos, ancho, alto, margen, 0)
  if (!derecho) return null
  let mejor = derecho
  for (let giro = -maximo; giro <= maximo; giro++) {
    const e = encuadreGirado(puntos, ancho, alto, margen, giro)!
    if (e.zoom > mejor.zoom + 1e-6 || (Math.abs(e.zoom - mejor.zoom) < 1e-6 && Math.abs(giro) < Math.abs(mejor.giro))) mejor = e
  }
  return mejor.zoom - derecho.zoom >= ganancia ? mejor : derecho
}
