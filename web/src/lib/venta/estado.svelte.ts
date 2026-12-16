/**
 * Estado de la venta en taquilla y agencias (ADR-021): filtros, salida
 * abierta, tramo, ocupación en vivo (Mercure), asientos elegidos, cliente y
 * cotización. Las reglas puras están en `dominio/venta`.
 *
 * Lo elegido se arma en varias salidas: cada salida y tramo con asientos es
 * un grupo, que se conserva al cambiar de salida, fecha o estaciones. Al
 * cobrar, cada grupo es una venta con su factura y su ticket.
 *
 * Ida y vuelta: como en la página web, el regreso es otra búsqueda con el
 * origen y el destino al revés y su propia fecha. Cada sentido guarda sus
 * filtros, y sus asientos son grupos marcados con su sentido: al cobrar, la
 * ida y el regreso son ventas aparte.
 *
 * Vive mientras dura la sesión de la página: al volver a la venta, lo elegido
 * sigue ahí.
 */
import { suscribir } from '#lib/api/mercure.ts'
import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
import {
  alternar,
  bajadaPorDefecto,
  clasesDelTrayecto,
  depurarSeleccion,
  diaISO,
  estadoEnMapa,
  fecha as fechaDe,
  hora as horaDe,
  nuevoToken,
  subidaPorDefecto,
  sumarImportes,
  trayectoEntre,
} from '#lib/dominio/venta/modelo.ts'
import { emparejar, listaParaReasignar, motivoNoOperable, salidasReasignables, tramoDelBoleto } from '#lib/dominio/venta/reasignacion.ts'
import type { AsientoOcupado, BoletoOperable, Cliente, Comprobante, ContextoVenta, Cotizacion, ErrorVenta, Importe, SalidaDetalle, SalidaResumen } from '#lib/dominio/venta/types.ts'
import { acceso } from '#lib/estado/acceso.svelte.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { antesDeCerrarSesion } from '#lib/estado/sesion.svelte.ts'
import * as api from './api.ts'

export interface OpcionesCobro {
  tipoPago: number | null
  moneda: number | null
  enviarCorreo: boolean
  cortesia: boolean
  sinFacturaElectronica?: boolean
  /** Un ticket por asiento en vez de uno por venta (solo la impresión). */
  imprimirPorSeparado?: boolean
}

/** Hacia dónde va lo que se está eligiendo, con ida y vuelta. */
export type Sentido = 'ida' | 'regreso'

/** Los filtros de búsqueda de un sentido. */
interface FiltrosSentido {
  fecha: string
  estacionId: number | null
  destinoId: number | null
}

/** Asientos elegidos de una salida en un tramo: al cobrar, una venta. */
export interface GrupoVenta {
  /** `salida/trayecto`. */
  clave: string
  /** Con ida y vuelta, de cuál de los dos viajes es; si no, `ida`. */
  sentido: Sentido
  salidaId: number
  trayectoId: number
  /** Clave de idempotencia de su venta: la misma en los reintentos. */
  token: string
  asientos: number[]
  /** Número en el croquis de cada asiento elegido. */
  numeros: Record<number, number>
  /** Pasajero por asiento (si no, viaja el cliente de la venta). */
  pasajeros: Record<number, Cliente | null>
  cobrarTrayectoCompleto: boolean
  cotizacion: Cotizacion | null
  errorCotizacion: string
  /** Hora donde sube, «Sube → Baja» y empresa. */
  fecha: string
  ruta: string
  empresa: string | null
  /** Tópico Mercure de su ocupación. */
  topico: string
}

export interface Reasignacion {
  boletos: BoletoOperable[]
  ventaId: number
  /** Los filtros «Sube en» y «Baja en» que había: se reponen al terminar. */
  filtros: { estacionId: number | null; destinoId: number | null }
}

/** `27/09/2026 08:00 p. m.`: cuándo sale el viaje de un grupo. */
export const fechaCorta = (iso: string) => `${fechaDe(iso)} ${horaDe(iso)}`

const hoy = () => diaISO(new Date())

export class EstadoVenta {
  contexto = $state.raw<ContextoVenta | null>(null)
  errorCarga = $state('')

  /** Día de salida `AAAA-MM-DD` (hora local, como la API). */
  fecha = $state(hoy())
  estacionId = $state<number | null>(null)
  destinoId = $state<number | null>(null)
  /** Buscar por rango de fecha y hora (`AAAA-MM-DDTHH:MM`) en vez de un día. */
  porRango = $state(false)
  desde = $state(`${hoy()}T00:00`)
  hasta = $state(`${hoy()}T23:59`)
  salidas = $state.raw<SalidaResumen[]>([])
  cargandoSalidas = $state(false)
  /** Filtro por empresas sobre las salidas ya cargadas; vacío = todas. */
  empresaIds = $state<number[]>([])

  reasignacion = $state.raw<Reasignacion | null>(null)
  comprobanteReasignado = $state(false)

  salidaId = $state<number | null>(null)
  detalle = $state.raw<SalidaDetalle | null>(null)
  cargandoDetalle = $state(false)
  sube = $state<number | null>(null)
  baja = $state<number | null>(null)
  ocupados = $state.raw<AsientoOcupado[]>([])
  recomendados = $state.raw<AsientoOcupado[]>([])
  /** Asiento cuyo detalle se abre cuando entre el croquis (se llegó desde un asiento relacionado). */
  asientoPorAbrir = $state<number | null>(null)

  grupos = $state<GrupoVenta[]>([])
  cliente = $state.raw<Cliente | null>(null)

  /** Ida y vuelta: el regreso se busca con las estaciones al revés y su fecha. */
  idaVuelta = $state(false)
  sentido = $state<Sentido>('ida')
  /** Los filtros del sentido que no está a la vista. */
  #filtrosOtro: FiltrosSentido | null = null
  observacion = $state('')

  vendiendo = $state(false)
  falloFacturacion = $state.raw<ErrorVenta | null>(null)
  comprobantes = $state.raw<Comprobante[]>([])

  /** «Cobrar el trayecto completo» de la salida abierta mientras aún no tiene asientos. */
  #completoSinGrupo = $state(false)
  #desuscribir: (() => void) | null = null
  #vigiladas = new Map<number, () => void>()
  #cotizando = new Map<string, number>()
  /** Hay una venta o reasignación de esta pantalla esperando respuesta. */
  #enviando = false
  #estacionVista: number | null | undefined = undefined
  #quitarOyente: () => void

  constructor() {
    // Cambio de estación de trabajo desde la cabecera, también con otra pantalla abierta.
    this.#quitarOyente = acceso.alCambiar(() => {
      const id = acceso.estacionTrabajo?.id ?? null
      if (this.#estacionVista === undefined || id === this.#estacionVista) return
      this.#estacionVista = id
      if (this.contexto) void this.alCambiarEstacion()
    })
  }

  // Derivados ---------------------------------------------------------------

  empresas = $derived.by(() => {
    const porId = new Map<number, string>()
    for (const r of this.salidas) if (r.empresa) porId.set(r.empresa.id, r.empresa.nombre)
    return [...porId].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre))
  })

  /** Sin canceladas, con el filtro de empresas y, reasignando, solo las que admiten los boletos. */
  visibles(lista: SalidaResumen[]): SalidaResumen[] {
    const filtradas = lista.filter((r) => r.estado !== 'cancelada' && (this.empresaIds.length === 0 || (r.empresa != null && this.empresaIds.includes(r.empresa.id))))
    // Con la venta pausada (ADR-080) no se reasigna a ella.
    return this.reasignacion ? salidasReasignables(filtradas.filter((r) => !r.ventaPausada), this.reasignacion.boletos, new Date()) : filtradas
  }
  salidasVisibles = $derived(this.visibles(this.salidas))

  trayectoId = $derived(this.detalle ? trayectoEntre(this.detalle, this.sube, this.baja) : null)
  claveActual = $derived(this.salidaId && this.trayectoId != null ? `${this.salidaId}/${this.trayectoId}` : null)
  grupoActual = $derived(this.grupos.find((g) => g.clave === this.claveActual) ?? null)
  seleccion = $derived(this.grupoActual?.asientos ?? [])
  cotizacion = $derived(this.grupoActual?.cotizacion ?? null)

  get cobrarTrayectoCompleto() {
    return this.grupoActual?.cobrarTrayectoCompleto ?? this.#completoSinGrupo
  }
  set cobrarTrayectoCompleto(v: boolean) {
    if (this.grupoActual) this.grupoActual.cobrarTrayectoCompleto = v
    else this.#completoSinGrupo = v
  }

  /** El primer error de tarifa; de otra salida, con su viaje delante. */
  errorCotizacion = $derived.by(() => {
    const g = this.grupos.find((x) => x.errorCotizacion)
    if (!g) return ''
    return g.clave === this.claveActual || this.grupos.length === 1 ? g.errorCotizacion : `${g.ruta}: ${g.errorCotizacion}`
  })
  totalAsientos = $derived(this.grupos.reduce((n, g) => n + g.asientos.length, 0))
  variasSalidas = $derived(this.grupos.length > 1)
  /** Se viaja un tramo intermedio de la ruta. */
  esTramoIntermedio = $derived(!!this.detalle && !this.detalle.trayectos.find((t) => t.id === this.trayectoId)?.completo)
  /** Cobrar el trayecto completo solo en un tramo intermedio y si el completo tiene tarifa. */
  puedeCobrarCompleto = $derived(this.esTramoIntermedio && !!this.detalle?.trayectos.some((t) => t.completo))
  clasesVendibles = $derived(this.detalle ? clasesDelTrayecto(this.detalle, this.trayectoId) : [])
  /** Por qué la salida ya no se vende: el croquis queda de solo lectura. */
  noVendible = $derived(this.detalle?.noVendible ?? null)
  estadoAsiento = $derived(
    estadoEnMapa(this.ocupados, this.seleccion, this.noVendible ? [] : this.clasesVendibles, this.noVendible ? [] : this.recomendados),
  )
  asientosCroquis = $derived(this.detalle?.croquis.filter((e): e is AsientoCroquis => e.tipo === 'asiento') ?? [])
  libres = $derived(this.asientosCroquis.length - this.ocupados.filter((o) => o.estado !== 'propio').length)
  #precios = $derived(new Map<number, Importe>((this.cotizacion?.asientos ?? []).map((a) => [a.asiento, a.precio])))
  /** Reasignando: cada boleto con el asiento que se le eligió y si cuesta lo mismo. */
  parejas = $derived(this.reasignacion ? emparejar(this.reasignacion.boletos, [...this.seleccion], this.#precios) : [])
  puedeReasignar = $derived(
    !!this.reasignacion && !!this.detalle && !this.noVendible && this.trayectoId != null && listaParaReasignar(this.parejas) && !this.vendiendo,
  )
  total = $derived<Importe | null>(sumarImportes(this.grupos.map((g) => g.cotizacion?.total ?? null)))
  puedeVender = $derived(!!this.cliente && this.grupos.length > 0 && this.grupos.every((g) => !!g.cotizacion && !g.errorCotizacion) && !this.vendiendo)

  #grupo = (clave: string) => this.grupos.find((g) => g.clave === clave) ?? null

  // Carga ---------------------------------------------------------------------

  async iniciar() {
    this.errorCarga = ''
    try {
      this.contexto = await api.fetchContexto()
      this.#estacionVista = acceso.estacionTrabajo?.id ?? null
      this.estacionId ??= this.contexto.estacion?.id ?? null
      await this.cargarSalidas()
    } catch (e) {
      this.errorCarga = e instanceof Error ? e.message : String(e)
    }
  }

  async refrescarContexto() {
    try {
      this.contexto = await api.fetchContexto()
    } catch {
      // El saldo de la agencia se verá desactualizado hasta el próximo refresco.
    }
  }

  async cargarSalidas() {
    this.cargandoSalidas = true
    try {
      const cuando = this.porRango ? { desde: this.desde, hasta: this.hasta } : { fecha: this.fecha }
      const lista = await api.fetchSalidas(cuando, this.estacionId, this.destinoId)
      this.salidas = lista
      this.empresaIds = this.empresaIds.filter((id) => lista.some((r) => r.empresa?.id === id))
      if (this.salidaId && !lista.some((r) => r.id === this.salidaId)) this.cerrarSalida()
    } catch (e) {
      this.salidas = []
      avisos.error(api.errorVenta(e)?.error ?? 'No se pudieron cargar las salidas.')
    } finally {
      this.cargandoSalidas = false
    }
  }

  /** Paginado por día. */
  moverDia(delta: number) {
    const [y, m, d] = this.fecha.split('-').map(Number)
    this.fecha = diaISO(new Date(y!, m! - 1, d! + delta))
    void this.cargarSalidas()
  }

  esHoy = $derived(this.fecha === hoy())

  /** Cambio de origen o destino: la salida abierta era del filtro anterior. */
  async cambiarFiltroEstacion() {
    this.cerrarSalida()
    await this.cargarSalidas()
  }

  /** Cambio de estación de trabajo: «Sube en» toma la nueva y «Baja en» vuelve a todas. */
  async alCambiarEstacion() {
    await this.refrescarContexto()
    const estacion = this.contexto?.estacion?.id ?? null
    if (this.reasignacion) {
      this.reasignacion = { ...this.reasignacion, filtros: { estacionId: estacion, destinoId: null } }
      return
    }
    this.estacionId = estacion
    this.destinoId = null
    await this.cambiarFiltroEstacion()
  }

  // Salida abierta --------------------------------------------------------------

  async elegirSalida(id: number) {
    if (id === this.salidaId && this.detalle) return
    this.cerrarSalida()
    this.salidaId = id
    this.cargandoDetalle = true
    try {
      const d = await api.fetchSalida(id)
      if (this.salidaId !== id) return
      this.detalle = d
      // Reasignando: el tramo del boleto, si la salida lo ofrece; si no, el viaje de la fila.
      const viaje = this.salidas.find((r) => r.id === id)?.viaje
      const tramo =
        (this.reasignacion ? tramoDelBoleto(d, this.reasignacion.boletos[0]!) : null) ??
        (viaje && trayectoEntre(d, viaje.sube.id, viaje.baja.id) != null ? { sube: viaje.sube.id, baja: viaje.baja.id } : null)
      this.sube = tramo?.sube ?? subidaPorDefecto(d, this.estacionId)
      this.baja = tramo?.baja ?? bajadaPorDefecto(d, this.sube)
      await this.#cargarOcupacion()
      if (this.salidaId !== id) return
      this.#desuscribir?.()
      this.#desuscribir = suscribir(d.topico, () => void this.#refrescarOcupacion())
      this.#vigilarOtras()
    } catch (e) {
      if (this.salidaId !== id) return
      avisos.error(api.errorVenta(e)?.error ?? 'No se pudo abrir la salida.')
      this.cerrarSalida()
    } finally {
      this.cargandoDetalle = false
    }
  }

  cerrarSalida() {
    this.#desuscribir?.()
    this.#desuscribir = null
    this.salidaId = null
    this.detalle = null
    this.ocupados = []
    this.recomendados = []
    this.#completoSinGrupo = false
    // Lo elegido se conserva al pasar a otra salida; reasignando, solo cuenta la abierta.
    if (this.reasignacion) this.grupos = []
    this.#vigilarOtras()
  }

  /** Vuelve a leer la salida abierta (tras anular o cambiar algo de ella). */
  async recargarSalida() {
    const abierta = this.salidaId
    await this.cargarSalidas()
    if (abierta != null && this.salidas.some((r) => r.id === abierta)) {
      this.cerrarSalida()
      await this.elegirSalida(abierta)
    }
  }

  async #cargarOcupacion(silenciosa = false) {
    if (!this.salidaId || this.trayectoId == null) return
    const r = await api.fetchOcupacion(this.salidaId, this.trayectoId, silenciosa)
    this.ocupados = r.asientos
    this.recomendados = r.recomendados ?? []
  }

  /**
   * Refresco en vivo: si otro vendió un asiento elegido, se avisa y se quita.
   * El aviso de la propia venta puede llegar antes que su respuesta.
   */
  async #refrescarOcupacion() {
    const durante = this.#enviando
    try {
      await this.#cargarOcupacion(true)
    } catch {
      return
    }
    if (durante || this.#enviando) return
    const depurada = depurarSeleccion(this.seleccion, this.ocupados)
    if (depurada.length !== this.seleccion.length) {
      avisos.aviso('Otro vendedor tomó un asiento que tenías elegido: lo quité de la selección.')
      this.fijarAsientos(depurada)
    }
  }

  /** Las otras salidas con asientos elegidos también se oyen. */
  #vigilarOtras() {
    const otras = new Map(this.grupos.filter((g) => g.salidaId !== this.salidaId).map((g) => [g.salidaId, g.topico]))
    for (const [id, dejar] of this.#vigiladas) {
      if (otras.has(id)) continue
      dejar()
      this.#vigiladas.delete(id)
    }
    for (const [id, topico] of otras) {
      if (!this.#vigiladas.has(id)) this.#vigiladas.set(id, suscribir(topico, () => void this.#depurarOtrasSalidas(id)))
    }
  }

  async #depurarOtrasSalidas(salida: number) {
    for (const g of this.grupos.filter((x) => x.salidaId === salida && x.clave !== this.claveActual)) {
      if (this.#enviando) return
      let tomados: AsientoOcupado[]
      try {
        tomados = (await api.fetchOcupacion(g.salidaId, g.trayectoId, true)).asientos
      } catch {
        continue
      }
      if (this.#enviando) return
      const vigente = this.#grupo(g.clave)
      if (!vigente) continue
      const depurada = depurarSeleccion(vigente.asientos, tomados)
      if (depurada.length === vigente.asientos.length) continue
      avisos.aviso(`Otro vendedor tomó un asiento que tenías elegido en ${vigente.ruta}: lo quité de la selección.`)
      this.#fijarAsientosDe(vigente.clave, depurada)
    }
  }

  // Selección -------------------------------------------------------------------

  /** Cambia los asientos de la salida abierta: crea su grupo con el primero y lo quita sin ninguno. */
  fijarAsientos(asientos: number[]) {
    const clave = this.claveActual
    const d = this.detalle
    if (!clave || !d || !this.salidaId || this.trayectoId == null) return
    if (!this.#grupo(clave)) {
      if (!asientos.length) return
      const nombre = (id: number | null) => d.paradas.find((p) => p.id === id)?.nombre ?? '—'
      this.grupos.push({
        clave,
        sentido: this.idaVuelta ? this.sentido : 'ida',
        salidaId: this.salidaId,
        trayectoId: this.trayectoId,
        token: nuevoToken(),
        asientos: [],
        numeros: {},
        pasajeros: {},
        cobrarTrayectoCompleto: this.#completoSinGrupo,
        cotizacion: null,
        errorCotizacion: '',
        fecha: d.paradas.find((p) => p.id === this.sube)?.hora ?? this.salidas.find((r) => r.id === d.id)?.viaje?.sube.hora ?? d.salida,
        ruta: `${nombre(this.sube)} → ${nombre(this.baja)}`,
        empresa: d.empresa?.nombre ?? null,
        topico: d.topico,
      })
    }
    const g = this.#grupo(clave)!
    for (const id of asientos) g.numeros[id] ??= this.asientosCroquis.find((a) => a.id === id)?.numero ?? id
    this.#fijarAsientosDe(clave, asientos)
  }

  #fijarAsientosDe(clave: string, asientos: number[]) {
    const g = this.#grupo(clave)
    if (!g) return
    if (!asientos.length) {
      this.grupos = this.grupos.filter((x) => x.clave !== clave)
      this.#cotizando.delete(clave)
      this.#vigilarOtras()
      return
    }
    for (const id of g.asientos) if (!asientos.includes(id)) delete g.pasajeros[id]
    g.asientos = asientos
    void this.#cotizarGrupo(clave)
  }

  quitarAsiento(clave: string, asiento: number) {
    const g = this.#grupo(clave)
    if (g) this.#fijarAsientosDe(clave, g.asientos.filter((id) => id !== asiento))
  }

  fijarPasajero(clave: string, asiento: number, pasajero: Cliente | null) {
    const g = this.#grupo(clave)
    if (g) g.pasajeros[asiento] = pasajero
  }

  alternarAsiento(id: number) {
    if (this.noVendible) return
    const r = this.reasignacion
    if (r && !this.seleccion.includes(id) && this.seleccion.length >= r.boletos.length) {
      avisos.aviso(`Solo puedes elegir ${r.boletos.length === 1 ? 'un asiento' : `${r.boletos.length} asientos`}: uno por boleto. Quita uno para cambiarlo.`)
      return
    }
    this.fijarAsientos(alternar(this.seleccion, id))
  }

  /** Cambiar «cobrar el trayecto completo» vuelve a cotizar. */
  fijarCobroCompleto(v: boolean) {
    this.cobrarTrayectoCompleto = v
    void this.recotizar()
  }

  async #cotizarGrupo(clave: string, cortesia = false) {
    const g = this.#grupo(clave)
    if (!g) return
    const n = (this.#cotizando.get(clave) ?? 0) + 1
    this.#cotizando.set(clave, n)
    const vigente = () => (this.#cotizando.get(clave) === n ? this.#grupo(clave) : null)
    g.errorCotizacion = ''
    try {
      const c = await api.cotizar({
        salida: g.salidaId,
        trayecto: g.trayectoId,
        asientos: [...g.asientos],
        cobrarTrayectoCompleto: g.cobrarTrayectoCompleto,
        cortesia,
        venta: this.reasignacion?.ventaId,
      })
      const actual = vigente()
      if (actual) actual.cotizacion = c
    } catch (e) {
      const actual = vigente()
      if (!actual) return
      actual.cotizacion = null
      actual.errorCotizacion = api.errorVenta(e)?.error ?? 'No se pudo calcular la tarifa.'
    }
  }

  /** Vuelve a cotizar todo lo elegido (como cortesía, al emitirla). */
  async recotizar(cortesia = false) {
    await Promise.all(this.grupos.map((g) => this.#cotizarGrupo(g.clave, cortesia)))
  }

  // Venta -------------------------------------------------------------------------

  /**
   * Una venta por grupo, una tras otra, cada una con su factura y su ticket.
   * Si una falla, se detiene ahí: las anteriores quedan vendidas y esa y las
   * siguientes siguen elegidas. Sin factura electrónica solo va la primera.
   */
  async vender(opciones: OpcionesCobro): Promise<Comprobante[]> {
    const cliente = this.cliente
    if (!this.puedeVender || !cliente) return []
    this.vendiendo = true
    this.falloFacturacion = null
    const hechos: Comprobante[] = []
    let sinFactura = opciones.sinFacturaElectronica ?? false
    this.#enviando = true
    try {
      for (const g of [...this.grupos]) {
        try {
          hechos.push(
            await api.vender({
              token: g.token,
              salida: g.salidaId,
              trayecto: g.trayectoId,
              asientos: g.asientos.map((asiento) => ({ asiento, cliente: g.pasajeros[asiento]?.id ?? null })),
              cliente: cliente.id,
              // Lugar de emisión: la estación del usuario, no el filtro «Sube en».
              estacion: this.contexto?.canal === 'estacion' ? (this.contexto.estacion?.id ?? null) : null,
              observacion: this.observacion.trim() || null,
              cobrarTrayectoCompleto: g.cobrarTrayectoCompleto,
              tipoPago: opciones.tipoPago,
              moneda: opciones.moneda,
              enviarCorreo: opciones.enviarCorreo,
              cortesia: opciones.cortesia,
              sinFacturaElectronica: sinFactura,
            }),
          )
          this.grupos = this.grupos.filter((x) => x.clave !== g.clave)
          sinFactura = false
        } catch (e) {
          await this.#rechazada(e, g, hechos.length > 0 || this.grupos.length > 1)
          break
        }
      }
    } finally {
      this.#enviando = false
      this.vendiendo = false
    }
    if (hechos.length) {
      this.comprobantes = [...this.comprobantes, ...hechos]
      this.comprobanteReasignado = false
      if (!this.grupos.length) this.terminarVenta()
      if (this.contexto?.canal === 'agencia') void this.refrescarContexto()
      void this.#refrescarOcupacion()
      void this.cargarSalidas()
      this.#vigilarOtras()
    }
    return hechos
  }

  async #rechazada(e: unknown, g: GrupoVenta, conViaje: boolean) {
    const err = api.errorVenta(e)
    const motivo = (texto: string) => (conViaje ? `${g.ruta} (${fechaCorta(g.fecha)}): ${texto}` : texto)
    if (err?.codigo === 'facturacion') {
      this.falloFacturacion = { ...err, error: motivo(err.error) }
      return
    }
    // Sin el permiso de cortesía o pasado su límite se ofrece pedir una autorización (ADR-040).
    if (autorizaciones.ofrecer(e)) return
    avisos.error(motivo(err?.error ?? 'No se pudo registrar la venta.'))
    if (err?.codigo === 'asientos_no_disponibles') {
      if (g.salidaId === this.salidaId) await this.#refrescarOcupacion()
      else await this.#depurarOtrasSalidas(g.salidaId)
    }
    if (err?.codigo === 'saldo_insuficiente') void this.refrescarContexto()
  }

  /** Deja lista la pantalla para la siguiente venta (misma salida). */
  terminarVenta() {
    this.grupos = []
    this.#soloIda()
    this.#cotizando.clear()
    this.observacion = ''
    this.falloFacturacion = null
    this.#vigilarOtras()
  }

  /** «Nueva venta»: cierra los comprobantes y limpia cliente y salida; conserva fecha y filtros. */
  nuevaVenta() {
    this.comprobantes = []
    if (this.grupos.length) return
    this.cliente = null
    this.observacion = ''
    this.cerrarSalida()
  }

  /** No se reintenta la que falló: lo que no se vendió sigue elegido, con claves nuevas. */
  cancelarVenta() {
    this.falloFacturacion = null
    for (const g of this.grupos) g.token = nuevoToken()
  }

  // Ida y vuelta -----------------------------------------------------------------

  /** Los filtros a la vista. */
  #filtros = (): FiltrosSentido => ({ fecha: this.fecha, estacionId: this.estacionId, destinoId: this.destinoId })

  /** La fecha de cada sentido: la de la vista o la guardada. */
  fechaDe(s: Sentido): string | null {
    if (s === this.sentido) return this.fecha
    return this.#filtrosOtro?.fecha ?? null
  }

  /** Enciende o apaga la ida y vuelta. Al apagarla se sueltan los asientos del regreso. */
  async fijarIdaVuelta(activa: boolean) {
    if (activa === this.idaVuelta) return
    if (activa) {
      this.idaVuelta = true
      return
    }
    if (this.sentido === 'regreso') await this.cambiarSentido('ida')
    for (const g of this.grupos.filter((x) => x.sentido === 'regreso')) this.#fijarAsientosDe(g.clave, [])
    this.#soloIda()
  }

  /**
   * Pasa a buscar la ida o el regreso. La primera vez, el regreso sale de
   * donde baja la ida hacia donde sube, el mismo día; después, cada sentido
   * vuelve con sus filtros. El regreso nunca queda antes que la ida.
   */
  async cambiarSentido(s: Sentido) {
    if (s === this.sentido || (s === 'regreso' && !this.idaVuelta)) return
    const actual = this.#filtros()
    const ida = this.sentido === 'ida' ? actual : this.#filtrosOtro
    let destino = this.#filtrosOtro ?? { fecha: actual.fecha, estacionId: actual.destinoId, destinoId: actual.estacionId }
    if (s === 'regreso' && ida && destino.fecha < ida.fecha) destino = { ...destino, fecha: ida.fecha }
    this.#filtrosOtro = actual
    this.sentido = s
    this.fecha = destino.fecha
    this.estacionId = destino.estacionId
    this.destinoId = destino.destinoId
    this.cerrarSalida()
    await this.cargarSalidas()
  }

  /** Vuelve a una venta de un solo viaje, con los filtros que estén a la vista. */
  #soloIda() {
    this.idaVuelta = false
    this.sentido = 'ida'
    this.#filtrosOtro = null
  }

  // Reasignación ------------------------------------------------------------------

  async iniciarReasignacion(ids: number[]): Promise<boolean> {
    if (!this.contexto) await this.iniciar()
    let boletos: BoletoOperable[]
    try {
      boletos = await api.fetchBoletos(ids)
    } catch (e) {
      avisos.error(api.errorVenta(e)?.error ?? 'No se pudieron cargar los boletos.')
      return false
    }
    const bloqueo = motivoNoOperable(boletos)
    if (bloqueo) {
      avisos.error(bloqueo)
      return false
    }
    if (new Set(boletos.map((b) => b.venta.id)).size > 1) {
      avisos.error('Los boletos de una reasignación deben ser de una misma venta.')
      return false
    }
    if (this.sentido === 'regreso') await this.cambiarSentido('ida')
    this.#soloIda()
    this.cerrarSalida()
    this.grupos = []
    const filtros = this.reasignacion?.filtros ?? { estacionId: this.estacionId, destinoId: this.destinoId }
    const b = boletos[0]!
    this.reasignacion = { boletos, ventaId: b.venta.id, filtros }
    this.cliente = b.venta.cliente
    const salida = new Date(b.salida.fecha)
    this.fecha = diaISO(salida.getTime() > Date.now() ? salida : new Date())
    this.empresaIds = []
    this.estacionId = b.trayecto.origenId
    this.destinoId = b.trayecto.destinoId
    this.porRango = false
    await this.cargarSalidas()
    return true
  }

  cancelarReasignacion() {
    this.#terminarReasignacion()
    this.cliente = null
    this.cerrarSalida()
    this.terminarVenta()
    void this.cargarSalidas()
  }

  #terminarReasignacion() {
    const filtros = this.reasignacion?.filtros
    this.reasignacion = null
    if (!filtros) return
    this.estacionId = filtros.estacionId
    this.destinoId = filtros.destinoId
  }

  /** Registra la reasignación; devuelve el comprobante de los boletos nuevos. */
  async reasignar(): Promise<Comprobante | null> {
    const r = this.reasignacion
    if (!this.puedeReasignar || !r || !this.salidaId) return null
    this.vendiendo = true
    this.#enviando = true
    try {
      const c = await api.reasignarBoletos({
        boletos: r.boletos.map((b) => b.id),
        salida: this.salidaId,
        trayecto: this.trayectoId,
        asientos: [...this.seleccion],
        cobrarTrayectoCompleto: this.cobrarTrayectoCompleto,
      })
      this.#enviando = false
      this.comprobantes = [c]
      this.comprobanteReasignado = true
      this.#terminarReasignacion()
      this.cliente = null
      this.terminarVenta()
      void this.#refrescarOcupacion()
      void this.cargarSalidas()
      return c
    } catch (e) {
      this.#enviando = false
      if (autorizaciones.ofrecer(e)) return null
      const err = api.errorVenta(e)
      avisos.error(err?.error ?? 'No se pudo reasignar.')
      if (err?.codigo === 'asientos_no_disponibles') await this.#refrescarOcupacion()
      return null
    } finally {
      this.vendiendo = false
    }
  }

  /** Sin suscripciones ni oyentes: la sesión terminó. */
  destruir() {
    this.grupos = []
    this.cerrarSalida()
    this.#quitarOyente()
  }
}

let instancia: EstadoVenta | null = null
/** La venta de esta pestaña (una sola: se conserva al ir y volver). */
export const venta = () => (instancia ??= new EstadoVenta())
/** Al cerrar sesión: lo elegido no pasa al siguiente usuario. */
export function olvidarVenta() {
  instancia?.destruir()
  instancia = null
}
antesDeCerrarSesion(olvidarVenta)
