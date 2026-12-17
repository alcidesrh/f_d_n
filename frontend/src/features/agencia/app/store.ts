/**
 * Venta en la app de agencias (ADR-086): filtros de la pantalla de salidas,
 * los tramos elegidos (ida y, si es ida y vuelta, regreso), el cliente y el
 * resultado. Cada tramo es una venta propia, con su clave de idempotencia; el
 * boleto de las dos va en un solo correo.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { elegirRutasAgencia, enviarBoletoAgencia, fetchRutasAgencia } from '@/core/agencia/appApi'
import type { RutasAgencia } from '@/core/agencia/appTypes'
import { correoValido, salidasDeLaAgencia, salidasDeRegreso } from '@/core/agencia/appVenta'
import * as api from '@/core/venta/api'
import { alternar, clasesDelTrayecto, diaISO, estadoEnMapa, nuevoToken, sumarImportes } from '@/core/venta/modelo'
import type { AsientoOcupado, Cliente, Comprobante, ContextoVenta, Cotizacion, SalidaDetalle, SalidaResumen } from '@/core/venta/types'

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

function mensaje(e: unknown, porDefecto: string): string {
  return api.errorVenta(e)?.error ?? porDefecto
}

export const useVentaAgenciaStore = defineStore('venta-agencia', () => {
  const rutas = shallowRef<RutasAgencia | null>(null)
  const contexto = shallowRef<ContextoVenta | null>(null)

  // Pantalla de salidas
  const fecha = ref(new Date())
  const rutaId = ref<number | null>(null)
  const idaYVuelta = ref(false)
  const salidas = shallowRef<SalidaResumen[]>([])
  const cargando = ref(false)
  const error = ref('')

  // Regreso
  const fechaRegreso = ref(new Date())
  const salidasRegreso = shallowRef<SalidaResumen[]>([])
  const cargandoRegreso = ref(false)

  const tramos = ref<Record<TipoTramo, Tramo | null>>({ ida: null, regreso: null })
  const cliente = ref<Cliente | null>(null)
  const correo = ref('')
  const vendiendo = ref(false)
  const resultado = ref<Resultado | null>(null)

  const elegidas = computed(() => rutas.value?.elegidas ?? [])
  const primeraVez = computed(() => !!rutas.value && rutas.value.elegidas.length === 0)
  const opcionesRuta = computed(() => (rutas.value?.rutas ?? []).filter((r) => elegidas.value.includes(r.id)))
  const visibles = computed(() => salidasDeLaAgencia(salidas.value, elegidas.value, rutaId.value))
  const regresos = computed(() => (tramos.value.ida ? salidasDeRegreso(salidasRegreso.value, tramos.value.ida.salida.ruta) : []))
  /** La ida y, si es ida y vuelta, el regreso. */
  const tramosElegidos = computed(() => (idaYVuelta.value ? (['ida', 'regreso'] as const) : (['ida'] as const)).map((t) => tramos.value[t]).filter((t): t is Tramo => t !== null))
  const total = computed(() => sumarImportes(tramosElegidos.value.map((t) => t.cotizacion?.total ?? null)))
  const listoParaVender = computed(
    () =>
      !!cliente.value &&
      correoValido(correo.value) &&
      tramosElegidos.value.length === (idaYVuelta.value ? 2 : 1) &&
      tramosElegidos.value.every((t) => t.seleccion.length > 0 && (t.vendido || (t.cotizacion && !t.errorCotizacion))) &&
      !vendiendo.value,
  )

  async function cargarRutas() {
    rutas.value = await fetchRutasAgencia()
    if (rutaId.value && !elegidas.value.includes(rutaId.value)) rutaId.value = null
  }

  async function guardarRutas(ids: number[]) {
    const r = await elegirRutasAgencia(ids)
    rutas.value = { rutas: rutas.value?.rutas ?? [], elegidas: r.elegidas }
    if (rutaId.value && !r.elegidas.includes(rutaId.value)) rutaId.value = null
  }

  async function cargarContexto() {
    contexto.value = await api.fetchContexto().catch(() => contexto.value)
  }

  let pedido = 0
  async function cargarSalidas() {
    const n = ++pedido
    cargando.value = true
    error.value = ''
    try {
      const lista = await api.fetchSalidas({ fecha: diaISO(fecha.value) }, null)
      if (n === pedido) salidas.value = lista
    } catch (e) {
      if (n === pedido) error.value = mensaje(e, 'No se pudieron cargar las salidas.')
    } finally {
      if (n === pedido) cargando.value = false
    }
  }

  let pedidoRegreso = 0
  async function cargarRegresos() {
    const n = ++pedidoRegreso
    cargandoRegreso.value = true
    try {
      const lista = await api.fetchSalidas({ fecha: diaISO(fechaRegreso.value) }, null)
      if (n === pedidoRegreso) salidasRegreso.value = lista
    } catch (e) {
      if (n === pedidoRegreso) error.value = mensaje(e, 'No se pudieron cargar las salidas de regreso.')
    } finally {
      if (n === pedidoRegreso) cargandoRegreso.value = false
    }
  }

  /** Elige la salida de un tramo y carga su croquis y ocupación. Si cambia la ida, el regreso se descarta. */
  async function elegirSalida(tipo: TipoTramo, salida: SalidaResumen) {
    const actual = tramos.value[tipo]
    if (actual?.salida.id === salida.id && actual.detalle) return
    if (tipo === 'ida') {
      tramos.value.regreso = null
      fechaRegreso.value = new Date(fecha.value)
    }
    tramos.value[tipo] = { salida, detalle: null, trayecto: null, ocupados: [], recomendados: [], seleccion: [], cotizacion: null, errorCotizacion: null, token: nuevoToken(), vendido: null }
    const detalle = await api.fetchSalida(salida.id)
    const tramo = tramos.value[tipo]
    if (!tramo || tramo.salida.id !== salida.id) return
    tramo.detalle = detalle
    tramo.trayecto = trayectoDe(salida, detalle)
    await refrescarOcupacion(tipo)
  }

  async function refrescarOcupacion(tipo: TipoTramo) {
    const tramo = tramos.value[tipo]
    if (!tramo?.detalle || tramo.vendido) return
    const { asientos, recomendados } = await api.fetchOcupacion(tramo.salida.id, tramo.trayecto, true)
    tramo.ocupados = asientos
    tramo.recomendados = recomendados
    const tomados = new Set(asientos.filter((o) => o.estado !== 'propio').map((o) => o.asiento))
    const antes = tramo.seleccion.length
    tramo.seleccion = tramo.seleccion.filter((id) => !tomados.has(id))
    if (tramo.seleccion.length !== antes) void cotizar(tipo)
  }

  /** En el regreso se eligen tantos asientos como en la ida. */
  const maximo = (tipo: TipoTramo) => (tipo === 'regreso' ? (tramos.value.ida?.seleccion.length ?? Infinity) : Infinity)

  function estadoAsiento(tipo: TipoTramo) {
    const tramo = tramos.value[tipo]
    if (!tramo?.detalle) return () => undefined
    return estadoEnMapa(tramo.ocupados, tramo.seleccion, clasesDelTrayecto(tramo.detalle, tramo.trayecto), tramo.recomendados)
  }

  function alternarAsiento(tipo: TipoTramo, id: number) {
    const tramo = tramos.value[tipo]
    if (!tramo || tramo.vendido) return
    tramo.seleccion = alternar(tramo.seleccion, id, maximo(tipo))
    if (tipo === 'ida' && tramos.value.regreso && tramos.value.regreso.seleccion.length > tramo.seleccion.length) {
      tramos.value.regreso.seleccion = tramos.value.regreso.seleccion.slice(0, tramo.seleccion.length)
      void cotizar('regreso')
    }
    void cotizar(tipo)
  }

  let cotizaciones = 0
  async function cotizar(tipo: TipoTramo) {
    const tramo = tramos.value[tipo]
    if (!tramo) return
    const n = ++cotizaciones
    const asientos = [...tramo.seleccion]
    if (!asientos.length) {
      tramo.cotizacion = null
      tramo.errorCotizacion = null
      return
    }
    try {
      const c = await api.cotizar({ salida: tramo.salida.id, trayecto: tramo.trayecto, asientos })
      if (n === cotizaciones || tramo.seleccion.join() === asientos.join()) {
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
  async function vender(): Promise<Resultado | null> {
    if (!listoParaVender.value || !cliente.value) return null
    vendiendo.value = true
    const r: Resultado = { ventas: [], correo: null, errorCorreo: null, error: null }
    try {
      for (const tramo of tramosElegidos.value) {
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
            cliente: cliente.value.id,
            enviarCorreo: false,
          })
          r.ventas.push(tramo.vendido)
        } catch (e) {
          r.error = mensaje(e, 'No se pudo registrar la venta.')
          if (api.errorVenta(e)?.codigo === 'asientos_no_disponibles') void refrescarOcupacion(tramo === tramos.value.ida ? 'ida' : 'regreso')
          break
        }
      }
      const destino = correo.value.trim()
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
      vendiendo.value = false
    }
    resultado.value = r
    void cargarContexto()
    return r
  }

  /** Limpia la venta (conserva día, ruta e ida y vuelta). */
  function nuevaVenta() {
    tramos.value = { ida: null, regreso: null }
    cliente.value = null
    correo.value = ''
    resultado.value = null
  }

  return {
    rutas,
    contexto,
    fecha,
    rutaId,
    idaYVuelta,
    salidas,
    cargando,
    error,
    fechaRegreso,
    cargandoRegreso,
    tramos,
    cliente,
    correo,
    vendiendo,
    resultado,
    elegidas,
    primeraVez,
    opcionesRuta,
    visibles,
    regresos,
    tramosElegidos,
    total,
    listoParaVender,
    cargarRutas,
    guardarRutas,
    cargarContexto,
    cargarSalidas,
    cargarRegresos,
    elegirSalida,
    refrescarOcupacion,
    estadoAsiento,
    alternarAsiento,
    maximo,
    vender,
    nuevaVenta,
  }
})
