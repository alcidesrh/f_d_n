/**
 * Búsqueda y elección de asientos (ADR-023): origen, destino, fecha (y
 * regreso), las salidas de cada sentido y los asientos elegidos en el croquis.
 * La elección es local hasta «Pagar asientos»: ahí se aparta todo junto en el
 * backend (`carrito.reservar`).
 *
 * Se guarda en `sessionStorage` para volver del pago (o recargar) sin perder
 * la elección.
 */
import * as api from '#lib/dominio/api.ts'
import { alternarAsiento, sumaCentavos, tomadosPorOtros, type AsientoElegido } from '#lib/dominio/modelo.ts'
import type { Conflicto, Salida, SalidaPublico, ViajePedido } from '#lib/dominio/tipos.ts'
import { configuracion } from './catalogos.svelte.ts'

export type Sentido = 'ida' | 'regreso'
export const SENTIDOS: readonly Sentido[] = ['ida', 'regreso']

export interface Busqueda {
  origen: number | null
  destino: number | null
  /** `AAAA-MM-DD` */
  fecha: string | null
  idaVuelta: boolean
  regreso: string | null
}

export interface Eleccion {
  salida: Salida
  asientos: AsientoElegido[]
}

export interface Lista {
  salidas: Salida[]
  cargando: boolean
  /** Código de error de la API (traducible) y su mensaje. */
  error: { codigo: string; mensaje: string } | null
  /** Clave de la búsqueda que cargó la lista (descarta respuestas viejas). */
  clave: string
}

const CLAVE = 'fdn.viaje'

function leer(): { busqueda?: Partial<Busqueda>; elegida?: Partial<Record<Sentido, Eleccion | null>> } {
  if (typeof window === 'undefined') return {}
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? '{}')
  } catch {
    return {}
  }
}

const listaVacia = (): Lista => ({ salidas: [], cargando: false, error: null, clave: '' })

class Viaje {
  busqueda = $state<Busqueda>({ origen: null, destino: null, fecha: null, idaVuelta: false, regreso: null })
  listas = $state<Record<Sentido, Lista>>({ ida: listaVacia(), regreso: listaVacia() })
  /** La salida desplegada de cada sentido (su croquis a la vista). */
  abierta = $state<Record<Sentido, number | null>>({ ida: null, regreso: null })
  elegida = $state<Record<Sentido, Eleccion | null>>({ ida: null, regreso: null })
  /** Nombre de cada estación vista en el buscador (para los títulos). */
  nombres = $state<Record<number, string>>({})
  /** Sube cuando hay que recargar los croquis abiertos (p. ej. tras un 409). */
  version = $state(0)

  sentidos = $derived<Sentido[]>(this.busqueda.idaVuelta ? ['ida', 'regreso'] : ['ida'])
  completa = $derived(!!(this.busqueda.origen && this.busqueda.destino && this.busqueda.fecha))
  totalCentavos = $derived(this.sentidos.reduce((t, s) => t + sumaCentavos(this.elegida[s]?.asientos ?? []), 0))
  cantidad = $derived(this.sentidos.reduce((n, s) => n + (this.elegida[s]?.asientos.length ?? 0), 0))
  /** Lo que falta para poder pagar: null si se puede. */
  falta = $derived.by<Sentido | null>(() => {
    if (!this.elegida.ida?.asientos.length) return 'ida'
    if (this.busqueda.idaVuelta && !this.elegida.regreso?.asientos.length) return 'regreso'
    return null
  })

  constructor() {
    const guardado = leer()
    Object.assign(this.busqueda, guardado.busqueda ?? {})
    Object.assign(this.elegida, guardado.elegida ?? {})
  }

  /** Guarda la búsqueda y la elección en la pestaña (lo llama un efecto de la página). */
  guardar() {
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify({ busqueda: $state.snapshot(this.busqueda), elegida: $state.snapshot(this.elegida) }))
    } catch {
      // sin almacenamiento: la elección dura lo que la pestaña
    }
  }

  /** Fecha de un sentido (`AAAA-MM-DD`): si la ida pasa del regreso, el regreso la sigue. */
  ponerFecha(s: Sentido, dia: string) {
    if (s === 'regreso') {
      this.busqueda.regreso = dia
      return
    }
    this.busqueda.fecha = dia
    if (this.busqueda.regreso && this.busqueda.regreso < dia) this.busqueda.regreso = dia
  }

  /** Parámetros de búsqueda de cada sentido (el regreso invierte origen y destino). */
  parametros(s: Sentido): { origen: number; destino: number; fecha: string } | null {
    const b = this.busqueda
    if (!b.origen || !b.destino) return null
    if (s === 'ida') return b.fecha ? { origen: b.origen, destino: b.destino, fecha: b.fecha } : null
    return b.idaVuelta && b.regreso ? { origen: b.destino, destino: b.origen, fecha: b.regreso } : null
  }

  /** Clave de la búsqueda de un sentido; vacía si falta algo. */
  claveDe(s: Sentido): string {
    const p = this.parametros(s)
    return p ? `${p.origen}-${p.destino}-${p.fecha}` : ''
  }

  async cargar(s: Sentido) {
    const p = this.parametros(s)
    const lista = this.listas[s]
    const clave = this.claveDe(s)
    lista.clave = clave
    if (!p) {
      lista.salidas = []
      lista.error = null
      this.abierta[s] = null
      return
    }
    lista.cargando = true
    lista.error = null
    try {
      const salidas = await api.salidas(p.origen, p.destino, p.fecha)
      if (lista.clave !== clave) return
      lista.salidas = salidas
      // La elección sigue si su salida sigue en la lista (con los datos al día).
      const e = this.elegida[s]
      const misma = e ? salidas.find((x) => x.id === e.salida.id && x.trayecto === e.salida.trayecto) : undefined
      this.elegida[s] = e && misma ? { ...e, salida: misma } : null
      if (this.abierta[s] !== null && !salidas.some((x) => x.id === this.abierta[s])) this.abierta[s] = null
    } catch (e) {
      if (lista.clave !== clave) return
      lista.salidas = []
      lista.error = e instanceof api.ErrorPublico ? { codigo: e.codigo, mensaje: e.message } : { codigo: 'general', mensaje: String(e) }
    } finally {
      if (lista.clave === clave) lista.cargando = false
    }
  }

  async buscar() {
    if (!this.busqueda.idaVuelta) {
      this.busqueda.regreso = null
      this.elegida.regreso = null
    }
    await Promise.all(SENTIDOS.map((s) => this.cargar(s)))
  }

  /** La lista de un sentido aún no llega (o ni se ha pedido). */
  cargandoLista(s: Sentido): boolean {
    return this.listas[s].cargando || this.listas[s].clave !== this.claveDe(s)
  }

  abrir(s: Sentido, salidaId: number) {
    this.abierta[s] = this.abierta[s] === salidaId ? null : salidaId
  }

  /** Toca un asiento libre. Elegir en otra salida del mismo sentido empieza de nuevo. Devuelve si se llegó al máximo. */
  tocar(s: Sentido, salida: Salida, asiento: AsientoElegido): boolean {
    const actual = this.elegida[s]?.salida.id === salida.id ? this.elegida[s]!.asientos : []
    const r = alternarAsiento(actual, asiento, configuracion.maxAsientos)
    this.elegida[s] = r.elegidos.length ? { salida, asientos: r.elegidos } : null
    return r.lleno
  }

  /** Quita de la elección lo que otro ocupó; devuelve los números quitados. */
  depurar(s: Sentido, detalle: SalidaPublico): number[] {
    const e = this.elegida[s]
    if (!e || e.salida.id !== detalle.id) return []
    const tomados = tomadosPorOtros(e.asientos, detalle.ocupacion)
    if (!tomados.length) return []
    const restantes = e.asientos.filter((a) => !tomados.some((t) => t.id === a.id))
    this.elegida[s] = restantes.length ? { ...e, asientos: restantes } : null
    return tomados.map((a) => a.numero)
  }

  /** Tras un 409: quita los asientos que otro tomó y pide recargar los croquis. */
  quitarConflictos(conflictos: readonly Conflicto[]) {
    for (const c of conflictos) {
      const s = this.sentidos[c.viaje]
      const e = s ? this.elegida[s] : null
      if (!s || !e) continue
      const restantes = e.asientos.filter((a) => !c.asientos.includes(a.id))
      this.elegida[s] = restantes.length ? { ...e, asientos: restantes } : null
    }
    this.version++
  }

  pedido(): ViajePedido[] {
    return this.sentidos
      .map((s) => this.elegida[s])
      .filter((e): e is Eleccion => !!e && e.asientos.length > 0)
      .map((e) => ({ salida: e.salida.id, trayecto: e.salida.trayecto, asientos: e.asientos.map((a) => a.id) }))
  }

  recordarNombres(estaciones: ReadonlyArray<{ id: number; nombre: string }>) {
    for (const e of estaciones) this.nombres[e.id] = e.nombre
  }

  /** Empieza de nuevo: búsqueda y elección vuelven a cero (sin fechas). */
  cancelar() {
    Object.assign(this.busqueda, { origen: null, destino: null, fecha: null, idaVuelta: false, regreso: null })
    this.elegida.ida = null
    this.elegida.regreso = null
    this.abierta.ida = null
    this.abierta.regreso = null
    this.listas.ida = listaVacia()
    this.listas.regreso = listaVacia()
  }
}

export const viaje = new Viaje()
