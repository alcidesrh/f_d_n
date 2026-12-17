/**
 * Tarifas sobre el mapa de una ruta (`/tarifas/mapa`, `GET /api/gestion-tarifas/ruta/{id}`).
 * Puro: filtros de las tarifas, qué trayectos llevan indicador y el punto donde va.
 */

export interface TarifaMapa {
  id: number
  nombre: string | null
  /** Clase del asiento: `A` o `B` (no la clase de bus). */
  clase: 'A' | 'B'
  empresaId: number | null
  empresa: string | null
  busId: number | null
  bus: string | null
  /** Clase de bus (`BusClase`), no la del asiento. */
  busClaseId: number | null
  busClase: string | null
  /** En unidades de su moneda. */
  precio: number | null
  importe: string | null
  /** `HH:mm`. */
  horaDesde: string | null
  horaHasta: string | null
  /** `AAAA-MM-DD HH:mm`. */
  vigenteDesde: string
  usuario: string | null
}

export interface ParadaMapa {
  orden: number
  enclaveId: number
  nombre: string
  latitud: number | null
  longitud: number | null
  /** Enclave inactivo: el mapa no muestra la parada (la ruta sí pasa por ella). */
  activo: boolean
}

/**
 * Par de paradas en orden de la ruta (`desde` < `hasta`, índices en `paradas`)
 * con sus tarifas (puede no tener ninguna). `id` es el del `Trayecto`.
 */
export interface TrayectoMapa {
  id: number
  desde: number
  hasta: number
  origen: string
  destino: string
  tarifas: TarifaMapa[]
}

export interface EmpresaMapa {
  id: number
  nombre: string
}

export interface RutaTarifasMapa {
  /** `null` para un trayecto origen→destino, que no es una ruta. */
  ruta: { id: number | null; nombre: string; paradas: ParadaMapa[] }
  trayectos: TrayectoMapa[]
  /** Las empresas del usuario (las de su alcance), para filtrar la lista. */
  empresas: EmpresaMapa[]
}

/**
 * Las tarifas de las empresas marcadas (`desmarcadas`: los ids que se
 * quitaron; vacío = todas). Una tarifa sin empresa rige para todas: se ve
 * mientras quede alguna marcada. Una de otra empresa (fuera de la lista) se
 * ve: solo se ocultan las desmarcadas.
 */
export function tarifasDeEmpresas(tarifas: TarifaMapa[], empresas: EmpresaMapa[], desmarcadas: readonly number[]): TarifaMapa[] {
  if (desmarcadas.length === 0) return tarifas
  const algunaMarcada = empresas.length === 0 || empresas.some((e) => !desmarcadas.includes(e.id))
  return tarifas.filter((t) => (t.empresaId === null ? algunaMarcada : !desmarcadas.includes(t.empresaId)))
}

/**
 * Los trayectos que llevan indicador en el mapa: los que tienen alguna tarifa
 * a la vista y, con un trayecto elegido (origen y destino), ese aunque no
 * tenga ninguna, para agregarle la primera.
 */
export function trayectosConIndicador<T extends Pick<TrayectoMapa, 'tarifas'>>(trayectos: T[], elegido: boolean): T[] {
  return elegido ? trayectos : trayectos.filter((t) => t.tarifas.length > 0)
}

export interface FiltroMapaTarifa {
  empresaId: number | null
  clase: 'A' | 'B' | null
  busId: number | null
  busClaseId: number | null
  precioMin: number | null
  precioMax: number | null
  /** `AAAA-MM-DD`: tarifas vigentes desde (inclusive). */
  vigenteDesde: string | null
  /** `AAAA-MM-DD`: tarifas vigentes desde no después de (inclusive). */
  vigenteHasta: string | null
}

export const FILTRO_MAPA_VACIO: Readonly<FiltroMapaTarifa> = {
  empresaId: null,
  clase: null,
  busId: null,
  busClaseId: null,
  precioMin: null,
  precioMax: null,
  vigenteDesde: null,
  vigenteHasta: null,
}

/** Las tarifas que cumplen todos los términos elegidos (AND). Un rango sin precio no deja pasar tarifas sin precio. */
export function filtrarTarifas(tarifas: TarifaMapa[], filtro: FiltroMapaTarifa): TarifaMapa[] {
  return tarifas.filter((t) => {
    if (filtro.empresaId !== null && t.empresaId !== filtro.empresaId) return false
    if (filtro.clase !== null && t.clase !== filtro.clase) return false
    if (filtro.busId !== null && t.busId !== filtro.busId) return false
    if (filtro.busClaseId !== null && t.busClaseId !== filtro.busClaseId) return false
    if (filtro.precioMin !== null && (t.precio === null || t.precio < filtro.precioMin))
      return false
    if (filtro.precioMax !== null && (t.precio === null || t.precio > filtro.precioMax))
      return false
    const dia = t.vigenteDesde.slice(0, 10)
    if (filtro.vigenteDesde !== null && dia < filtro.vigenteDesde) return false
    if (filtro.vigenteHasta !== null && dia > filtro.vigenteHasta) return false
    return true
  })
}

/** Distancia aproximada (km) entre dos puntos; basta para repartir la mitad de un tramo. */
function distanciaKm(
  a: { latitud: number; longitud: number },
  b: { latitud: number; longitud: number },
): number {
  const cos = Math.cos((((a.latitud + b.latitud) / 2) * Math.PI) / 180)
  return Math.hypot((b.longitud - a.longitud) * cos, b.latitud - a.latitud) * 111.32
}

/**
 * Punto a medio camino, por la línea de la ruta, entre las paradas `desde` y
 * `hasta`. `null` si alguna de ellas no tiene ubicación (no hay dónde dibujarlo).
 */
export function puntoMedio(
  paradas: ParadaMapa[],
  desde: number,
  hasta: number,
): [number, number] | null {
  const tramo: Array<{ latitud: number; longitud: number }> = []
  for (let i = desde; i <= hasta; i++) {
    const p = paradas[i]
    if (!p || p.latitud === null || p.longitud === null) return null
    tramo.push({ latitud: p.latitud, longitud: p.longitud })
  }
  if (tramo.length < 2) return null
  const largos = tramo.slice(1).map((p, i) => distanciaKm(tramo[i]!, p))
  const total = largos.reduce((s, l) => s + l, 0)
  let mitad = total / 2
  for (let i = 0; i < largos.length; i++) {
    const largo = largos[i]!
    if (mitad <= largo) {
      const f = largo === 0 ? 0 : mitad / largo
      const a = tramo[i]!
      const b = tramo[i + 1]!
      return [a.latitud + (b.latitud - a.latitud) * f, a.longitud + (b.longitud - a.longitud) * f]
    }
    mitad -= largo
  }
  const ultima = tramo[tramo.length - 1]!
  return [ultima.latitud, ultima.longitud]
}

/**
 * Modo «Enclave tarifas»: el enclave elegido es `paradas[0]` y cada trayecto
 * une a ese con otro (`desde` o `hasta` es 0). El otro extremo, como índice en `paradas`.
 */
export const otroExtremo = (t: Pick<TrayectoMapa, 'desde' | 'hasta'>): number => (t.desde === 0 ? t.hasta : t.desde)

/**
 * Dónde va el indicador de cada trayecto sobre la línea del enclave elegido
 * al otro extremo (0 en el elegido, 1 en el otro), por id del trayecto. A la
 * mitad; si con ese enclave hay tarifas en los dos sentidos, el que sale del
 * elegido un poco antes y el que llega un poco después, para que no se tapen.
 */
export function fraccionesEnEnclave(trayectos: Array<Pick<TrayectoMapa, 'id' | 'desde' | 'hasta'>>): Map<number, number> {
  const porOtro = new Map<number, number>()
  for (const t of trayectos) porOtro.set(otroExtremo(t), (porOtro.get(otroExtremo(t)) ?? 0) + 1)
  return new Map(trayectos.map((t) => [t.id, porOtro.get(otroExtremo(t))! > 1 ? (t.desde === 0 ? 0.4 : 0.6) : 0.5]))
}
