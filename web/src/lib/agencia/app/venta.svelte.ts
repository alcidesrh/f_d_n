/**
 * Venta en la app de agencias: día, ruta e «ida y vuelta», los tramos
 * elegidos (ida y, si hay, regreso), el cliente y el resultado. Cada tramo es
 * una venta propia, con su clave de idempotencia; el boleto de las dos va en
 * un solo correo. Vive mientras dura la página: las pantallas del flujo
 * (salidas, asientos, regreso, detalle, resultado) leen el mismo estado.
 */
import type { RutasAgencia } from '#lib/dominio/agencia/app-types.ts'
import type { EstadoAsiento } from '#lib/dominio/croquis/types.ts'
import { correoValido, salidasDeLaAgencia, salidasDeRegreso } from '#lib/dominio/agencia/app-venta.ts'
import { alternar, clasesDelTrayecto, diaISO, estadoEnMapa, nuevoToken, sumarImportes } from '#lib/dominio/venta/modelo.ts'
import type { AsientoOcupado, Cliente, Comprobante, ContextoVenta, Cotizacion, SalidaDetalle, SalidaResumen } from '#lib/dominio/venta/types.ts'
import * as api from '#lib/venta/api.ts'
import { elegirRutasAgencia, enviarBoletoAgencia, fetchRutasAgencia } from './api.ts'

export type TipoTramo = 'ida' | 'regreso'

export interface Tramo {
  salida: SalidaResumen
  detalle: SalidaDetalle | null
  trayecto: number | null
  ocupados: AsientoOcupado[]
  recomendados: AsientoOcupado[]
  seleccion: number[]
  cotizacion: Cotizacion | null
  errorCotizacion: string | null
  /** Se conserva al reintentar: la API no registra dos veces la misma venta. */
  token: string
  /** Ya vendido (si el otro tramo falló, este no se repite). */
  vendido: Comprobante | null
}

export interface Resultado {
  ventas: Comprobante[]
  /** A quién se envió el boleto; null si no se pidió. */
  correo: string | null
  /** El envío falló (la venta sí quedó). */
  errorCorreo: string | null
  /** No se pudo vender todo: el motivo. */
  error: string | null
}

/** El trayecto que vende la agencia: el del viaje de la lista o, si no, el completo. */
function trayectoDe(salida: SalidaResumen, detalle: SalidaDetalle): number | null {
  const delViaje = salida.viaje?.trayecto ?? null
  if (delViaje && detalle.trayectos.some((t) => t.id === delViaje)) return delViaje
  return detalle.trayectos.find((t) => t.completo)?.id ?? detalle.trayectos[0]?.id ?? null
}

const mensaje = (e: unknown, porDefecto: string) => api.errorVenta(e)?.error ?? porDefecto

const hoy = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export class VentaAgencia {
  rutas = $state.raw<RutasAgencia | null>(null)
  contexto = $state.raw<ContextoVenta | null>(null)

  fecha = $state(diaISO(new Date()))
  rutaId = $state<number | null>(null)
  idaYVuelta = $state(false)
  salidas = $state.raw<SalidaResumen[]>([])
  cargando = $state(false)
  error = $state('')

  fechaRegreso = $state(diaISO(new Date()))
  salidasRegreso = $state.raw<SalidaResumen[]>([])
  cargandoRegreso = $state(false)

  tramos = $state<Record<TipoTramo, Tramo | null>>({ ida: null, regreso: null })
  cliente = $state.raw<Cliente | null>(null)
  correo = $state('')
  vendiendo = $state(false)
  resultado = $state.raw<Resultado | null>(null)

  elegidas = $derived(this.rutas?.elegidas ?? [])
  primeraVez = $derived(!!this.rutas && this.rutas.elegidas.length === 0)
  opcionesRuta = $derived((this.rutas?.rutas ?? []).filter((r) => this.elegidas.includes(r.id)))
  visibles = $derived(salidasDeLaAgencia(this.salidas, this.elegidas, this.rutaId))
  regresos = $derived(this.tramos.ida ? salidasDeRegreso(this.salidasRegreso, this.tramos.ida.salida.ruta) : [])
  /** La ida y, si es ida y vuelta, el regreso. */
  tramosElegidos = $derived((this.idaYVuelta ? (['ida', 'regreso'] as const) : (['ida'] as const)).map((t) => this.tramos[t]).filter((t): t is Tramo => t !== null))
  total = $derived(sumarImportes(this.tramosElegidos.map((t) => t.cotizacion?.total ?? null)))
  listoParaVender = $derived(
    !!this.cliente &&
      correoValido(this.correo) &&
      this.tramosElegidos.length === (this.idaYVuelta ? 2 : 1) &&
      this.tramosElegidos.every((t) => t.seleccion.length > 0 && (t.vendido || (t.cotizacion && !t.errorCotizacion))) &&
      !this.vendiendo,
  )

  async cargarRutas() {
    this.rutas = await fetchRutasAgencia()
    if (this.rutaId && !this.elegidas.includes(this.rutaId)) this.rutaId = null
  }

  async guardarRutas(ids: number[]) {
    const r = await elegirRutasAgencia(ids)
    this.rutas = { rutas: this.rutas?.rutas ?? [], elegidas: r.elegidas }
    if (this.rutaId && !r.elegidas.includes(this.rutaId)) this.rutaId = null
  }

  async cargarContexto() {
    this.contexto = await api.fetchContexto().catch(() => this.contexto)
  }

  /** No se vende para un día pasado. */
  asegurarFecha() {
    if (this.fecha < diaISO(hoy())) this.fecha = diaISO(hoy())
  }

  #pedido = 0
  async cargarSalidas() {
    const n = ++this.#pedido
    this.cargando = true
    this.error = ''
    try {
      const lista = await api.fetchSalidas({ fecha: this.fecha }, null)
      if (n === this.#pedido) this.salidas = lista
    } catch (e) {
      if (n === this.#pedido) this.error = mensaje(e, 'No se pudieron cargar las salidas.')
    } finally {
      if (n === this.#pedido) this.cargando = false
    }
  }

  #pedidoRegreso = 0
  async cargarRegresos() {
    const n = ++this.#pedidoRegreso
    this.cargandoRegreso = true
    try {
      const lista = await api.fetchSalidas({ fecha: this.fechaRegreso }, null)
      if (n === this.#pedidoRegreso) this.salidasRegreso = lista
    } catch (e) {
      if (n === this.#pedidoRegreso) this.error = mensaje(e, 'No se pudieron cargar las salidas de regreso.')
    } finally {
      if (n === this.#pedidoRegreso) this.cargandoRegreso = false
    }
  }

  /** Elige la salida de un tramo y carga su croquis y ocupación. Si cambia la ida, el regreso se descarta. */
  async elegirSalida(tipo: TipoTramo, salida: SalidaResumen) {
    const actual = this.tramos[tipo]
    if (actual?.salida.id === salida.id && actual.detalle) return
    if (tipo === 'ida') {
      this.tramos.regreso = null
      this.fechaRegreso = this.fecha
    }
    this.tramos[tipo] = { salida, detalle: null, trayecto: null, ocupados: [], recomendados: [], seleccion: [], cotizacion: null, errorCotizacion: null, token: nuevoToken(), vendido: null }
    try {
      const detalle = await api.fetchSalida(salida.id)
      const tramo = this.tramos[tipo]
      if (!tramo || tramo.salida.id !== salida.id) return
      tramo.detalle = detalle
      tramo.trayecto = trayectoDe(salida, detalle)
      await this.refrescarOcupacion(tipo)
    } catch (e) {
      const tramo = this.tramos[tipo]
      if (tramo?.salida.id === salida.id) tramo.errorCotizacion = mensaje(e, 'No se pudo abrir el croquis de la salida.')
    }
  }

  async refrescarOcupacion(tipo: TipoTramo) {
    const tramo = this.tramos[tipo]
    if (!tramo?.detalle || tramo.vendido) return
    const { asientos, recomendados } = await api.fetchOcupacion(tramo.salida.id, tramo.trayecto, true)
    tramo.ocupados = asientos
    tramo.recomendados = recomendados
    const tomados = new Set(asientos.filter((o) => o.estado !== 'propio').map((o) => o.asiento))
    const antes = tramo.seleccion.length
    tramo.seleccion = tramo.seleccion.filter((id) => !tomados.has(id))
    if (tramo.seleccion.length !== antes) void this.cotizar(tipo)
  }

  /** En el regreso se eligen tantos asientos como en la ida. */
  maximo(tipo: TipoTramo): number {
    return tipo === 'regreso' ? (this.tramos.ida?.seleccion.length ?? Infinity) : Infinity
  }

  estadoAsiento(tipo: TipoTramo) {
    const tramo = this.tramos[tipo]
    if (!tramo?.detalle) return (): EstadoAsiento => 'disponible'
    return estadoEnMapa(tramo.ocupados, tramo.seleccion, clasesDelTrayecto(tramo.detalle, tramo.trayecto), tramo.recomendados)
  }

  alternarAsiento(tipo: TipoTramo, id: number) {
    const tramo = this.tramos[tipo]
    if (!tramo || tramo.vendido) return
    tramo.seleccion = alternar(tramo.seleccion, id, this.maximo(tipo))
    const regreso = this.tramos.regreso
    if (tipo === 'ida' && regreso && regreso.seleccion.length > tramo.seleccion.length) {
      regreso.seleccion = regreso.seleccion.slice(0, tramo.seleccion.length)
      void this.cotizar('regreso')
    }
    void this.cotizar(tipo)
  }

  #cotizaciones = 0
  async cotizar(tipo: TipoTramo) {
    const tramo = this.tramos[tipo]
    if (!tramo) return
    const n = ++this.#cotizaciones
    const asientos = [...tramo.seleccion]
    if (!asientos.length) {
      tramo.cotizacion = null
      tramo.errorCotizacion = null
      return
    }
    try {
      const c = await api.cotizar({ salida: tramo.salida.id, trayecto: tramo.trayecto, asientos })
      if (n === this.#cotizaciones || tramo.seleccion.join() === asientos.join()) {
        tramo.cotizacion = c
        tramo.errorCotizacion = null
      }
    } catch (e) {
      tramo.cotizacion = null
      tramo.errorCotizacion = mensaje(e, 'No se pudo calcular el precio.')
    }
  }

  /**
   * Registra la ida y, si hay, el regreso (dos ventas), y envía el boleto de
   * las dos al correo indicado. Si un tramo falla, lo ya vendido queda y se
   * informa en el resultado; al reintentar no se repite.
   */
  async vender(): Promise<Resultado | null> {
    const cliente = this.cliente
    if (!this.listoParaVender || !cliente) return null
    this.vendiendo = true
    const r: Resultado = { ventas: [], correo: null, errorCorreo: null, error: null }
    try {
      for (const tramo of this.tramosElegidos) {
        if (tramo.vendido) {
          r.ventas.push(tramo.vendido)
          continue
        }
        try {
          tramo.vendido = await api.vender({
            token: tramo.token,
            salida: tramo.salida.id,
            trayecto: tramo.trayecto,
            asientos: tramo.seleccion.map((asiento) => ({ asiento })),
            cliente: cliente.id,
            enviarCorreo: false,
          })
          r.ventas.push(tramo.vendido)
        } catch (e) {
          r.error = mensaje(e, 'No se pudo registrar la venta.')
          if (api.errorVenta(e)?.codigo === 'asientos_no_disponibles') void this.refrescarOcupacion(tramo === this.tramos.ida ? 'ida' : 'regreso').catch(() => undefined)
          break
        }
      }
      const destino = this.correo.trim()
      if (r.ventas.length && destino && !r.error) {
        const [primera, ...otras] = r.ventas
        try {
          await enviarBoletoAgencia(primera!.id, destino, otras.map((v) => v.id))
          r.correo = destino
        } catch (e) {
          r.errorCorreo = mensaje(e, 'No se pudo enviar el boleto.')
        }
      }
    } finally {
      this.vendiendo = false
    }
    this.resultado = r
    void this.cargarContexto()
    return r
  }

  /** Limpia la venta (conserva día, ruta e ida y vuelta). */
  nuevaVenta() {
    this.tramos = { ida: null, regreso: null }
    this.cliente = null
    this.correo = ''
    this.resultado = null
  }
}

export const ventaAgencia = new VentaAgencia()
