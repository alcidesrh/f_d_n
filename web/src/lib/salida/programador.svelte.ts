/**
 * Estado del programador de salidas (ADR-024, ADR-031): opciones (empresas,
 * buses, distribuciones), esquemas guardados, el formulario y la vista
 * previa. La lógica pura vive en `dominio/salida/programacion` (formulario →
 * payload) y `dominio/salida/plan` (vista previa y aviso).
 *
 * Los efectos (pedir la ruta elegida, la vista previa con espera, limpiar al
 * cambiar de empresa) los monta la pantalla con `vigilar()`.
 */
import { untrack } from 'svelte'
import { HttpError, textoDeError } from '#lib/api/http.ts'
import { busesPara } from '#lib/dominio/salida/buses.ts'
import { aDia } from '#lib/dominio/salida/filtro.ts'
import { mensajeResultado } from '#lib/dominio/salida/plan.ts'
import {
  aEsquema,
  automatizacion,
  aPayload,
  conEsquema,
  diasProgramados,
  difiereDeEsquema,
  errores as erroresDe,
  formInicial,
  horaValida,
  MAX_MOMENTOS,
  normalizarHora,
  type ProgramadorForm,
} from '#lib/dominio/salida/programacion.ts'
import type { BusOpcion, Esquema, Momento, OpcionesSalidas, RutaOpcion, VistaPrevia } from '#lib/dominio/salida/types.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { buscarRutas, eliminarEsquema, fetchEsquemas, fetchOpciones, guardarEsquema, programar, vistaPrevia } from './api.ts'

/** Espera antes de pedir la vista previa tras un cambio. */
const ESPERA_PREVIA_MS = 400

export class Programador {
  opciones = $state.raw<OpcionesSalidas | null>(null)
  sinPermiso = $state(false)
  form = $state<ProgramadorForm>(formInicial())
  /** La ruta elegida con su duración y paradas: se pide por id. */
  ruta = $state.raw<RutaOpcion | null>(null)

  esquemas = $state.raw<Esquema[]>([])
  esquemaId = $state<number | null>(null)
  guardandoEsquema = $state(false)
  /** Guardar la configuración como esquema nuevo al crear. */
  guardar = $state(false)
  nombreEsquema = $state('')

  previa = $state.raw<VistaPrevia | null>(null)
  cargandoPrevia = $state(false)
  errorPrevia = $state('')
  creando = $state(false)

  esquema = $derived(this.esquemas.find((e) => e.id === this.esquemaId) ?? null)
  cambiosEsquema = $derived(!!this.esquema && difiereDeEsquema(this.form, this.esquema))
  dias = $derived(diasProgramados(this.form))
  errores = $derived(erroresDe(this.form))

  /** Sin empresa propia (ve toda la flota): elige una para filtrar distribuciones y buses. */
  pideEmpresa = $derived(!!this.opciones && this.opciones.miEmpresaId === null && this.opciones.empresas.length > 1)
  empresas = $derived(new Map((this.opciones?.empresas ?? []).map((e) => [e.id, e.nombre])))
  clases = $derived(new Map((this.opciones?.clases ?? []).map((c) => [c.id, c.nombre])))
  busesVisibles = $derived(busesPara(this.opciones?.buses ?? [], { croquisId: null, empresaId: this.form.empresaId }))
  /** Solo las distribuciones que tiene algún bus visible: siempre hay un bus para asignar. */
  croquisVisibles = $derived.by(() => {
    const conBus = new Set(this.busesVisibles.map((b) => b.croquisId))
    return (this.opciones?.croquis ?? []).filter((c) => conBus.has(c.id))
  })

  /** La clave de la vista previa: null mientras el formulario tiene errores. */
  clavePrevia = $derived(this.errores.length ? null : JSON.stringify({ ...aPayload(this.form), guardarComo: undefined }))

  nuevas = $derived(this.previa?.resumen.nueva ?? 0)
  puedeCrear = $derived(!this.errores.length && !!this.previa && !this.cargandoPrevia && (this.nuevas > 0 || !!this.form.guardarComo))

  busDe = (id: number | null): BusOpcion | null => (id ? (this.opciones?.buses.find((b) => b.id === id) ?? null) : null)

  #pedidoRuta = 0
  #pedidoPrevia = 0
  #espera: ReturnType<typeof setTimeout> | undefined

  /** Los efectos del programador; se montan dentro de un componente. */
  vigilar() {
    $effect(() => {
      const id = this.form.rutaId
      const n = ++this.#pedidoRuta
      if (id === null) {
        this.ruta = null
        return
      }
      buscarRutas('', [id])
        .then((r) => n === this.#pedidoRuta && (this.ruta = r.items.find((x) => x.id === id) ?? null))
        .catch(() => n === this.#pedidoRuta && (this.ruta = null))
    })

    // Otra empresa: se quitan los buses de otra y las distribuciones que no tiene.
    $effect(() => {
      const empresaId = this.form.empresaId
      if (!empresaId) return
      untrack(() => {
        const disponibles = new Set(this.croquisVisibles.map((c) => c.id))
        for (const m of this.form.momentos) {
          if (m.busId && (this.busDe(m.busId)?.empresaId ?? empresaId) !== empresaId) m.busId = null
          if (m.croquisId && !disponibles.has(m.croquisId)) m.croquisId = null
        }
      })
    })

    $effect(() => {
      this.form.guardarComo = this.guardar ? this.nombreEsquema : null
    })

    // Vista previa con espera cada vez que el formulario es válido y cambia.
    $effect(() => {
      const clave = this.clavePrevia
      clearTimeout(this.#espera)
      if (clave) this.#espera = setTimeout(() => void this.cargarPrevia(), ESPERA_PREVIA_MS)
      return () => clearTimeout(this.#espera)
    })
  }

  /** Otra distribución: si el bus elegido no la tiene, se quita. */
  elegirCroquis(m: Momento, croquisId: number | null) {
    m.croquisId = croquisId
    if (m.busId && this.busDe(m.busId)?.croquisId !== croquisId) m.busId = null
  }

  /** Elegir un bus fija la distribución a la suya. */
  elegirBus(m: Momento, busId: number | null) {
    m.busId = busId
    const bus = this.busDe(busId)
    if (bus?.croquisId) m.croquisId = bus.croquisId
  }

  agregarHora() {
    if (this.form.momentos.length >= MAX_MOMENTOS) return
    const ultima = this.form.momentos[this.form.momentos.length - 1]
    this.form.momentos.push({ hora: ultima?.hora ?? '06:00', croquisId: ultima?.croquisId ?? null, busId: null })
  }

  quitarHora(i: number) {
    if (this.form.momentos.length > 1) this.form.momentos.splice(i, 1)
  }

  ordenarHoras() {
    const clave = (h: string) => (horaValida(h) ? normalizarHora(h) : h)
    this.form.momentos.sort((a, b) => clave(a.hora).localeCompare(clave(b.hora)))
  }

  /** Carga un esquema en el formulario (null: deja de editarlo; el formulario queda como está). */
  cargarEsquema(id: number | null) {
    this.esquemaId = id
    this.guardar = false
    const e = this.esquemas.find((x) => x.id === id)
    if (e) Object.assign(this.form, conEsquema($state.snapshot(this.form), e, (busId) => this.busDe(busId)?.croquisId ?? null))
  }

  async cargarPrevia() {
    const n = ++this.#pedidoPrevia
    this.cargandoPrevia = true
    this.errorPrevia = ''
    try {
      const r = await vistaPrevia(aPayload($state.snapshot(this.form)))
      if (n === this.#pedidoPrevia) this.previa = r
    } catch (e) {
      if (n === this.#pedidoPrevia) {
        this.previa = null
        this.errorPrevia = textoDeError(e)
      }
    } finally {
      if (n === this.#pedidoPrevia) this.cargandoPrevia = false
    }
  }

  /** Formulario vacío, sin esquema cargado y sin vista previa. */
  limpiar() {
    clearTimeout(this.#espera)
    this.#pedidoPrevia++
    this.cargandoPrevia = false
    this.previa = null
    this.errorPrevia = ''
    this.esquemaId = null
    this.guardar = false
    this.nombreEsquema = ''
    Object.assign(this.form, formInicial())
  }

  /** Crea las nuevas de la vista previa; con el resultado en el aviso, el programador queda limpio. */
  async crear() {
    if (this.creando || this.errores.length) return
    this.creando = true
    this.#pedidoPrevia++
    this.cargandoPrevia = false
    try {
      const r = await programar(aPayload($state.snapshot(this.form)))
      const aviso = mensajeResultado(r)
      if (aviso.severidad === 'success') avisos.exito(aviso.texto)
      else if (aviso.severidad === 'warn') avisos.aviso(aviso.texto)
      else avisos.info(aviso.texto)
      const nuevo = r.esquema
      if (nuevo) this.esquemas = [...this.esquemas.filter((e) => e.id !== nuevo.id), nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre))
      this.limpiar()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      this.creando = false
    }
  }

  /** Enciende, apaga o ajusta el modo automático (ADR-044); la cadencia cuenta desde el primer día del formulario. */
  async automatizarEsquema(automatico: boolean, horizonteDias: number) {
    const actual = this.esquema
    if (!actual) return
    this.guardandoEsquema = true
    try {
      const ancla = automatico && !actual.automatico ? (this.form.desde ?? null) : actual.ancla
      const e = await guardarEsquema(actual.id, automatizacion(actual, automatico, horizonteDias, ancla))
      this.esquemas = this.esquemas.map((x) => (x.id === e.id ? e : x))
      avisos.exito(
        e.automatico
          ? `«${e.nombre}» se mantiene programado ${e.horizonteDias} días adelante; las salidas se crean en segundo plano.`
          : `«${e.nombre}» ya no se programa solo. Las salidas creadas siguen.`,
      )
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      this.guardandoEsquema = false
    }
  }

  async actualizarEsquema() {
    const actual = this.esquema
    if (!actual) return
    this.guardandoEsquema = true
    try {
      const e = await guardarEsquema(actual.id, aEsquema($state.snapshot(this.form), actual.nombre))
      this.esquemas = this.esquemas.map((x) => (x.id === e.id ? e : x))
      avisos.exito(`Esquema «${e.nombre}» actualizado.`)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      this.guardandoEsquema = false
    }
  }

  /** @returns si se borró */
  async borrarEsquema(): Promise<boolean> {
    const actual = this.esquema
    if (!actual) return false
    this.guardandoEsquema = true
    try {
      const { id } = await eliminarEsquema(actual.id)
      this.esquemaId = null
      this.esquemas = this.esquemas.filter((x) => x.id !== id)
      avisos.exito(`Esquema «${actual.nombre}» borrado.`)
      return true
    } catch (e) {
      avisos.error(textoDeError(e))
      return false
    } finally {
      this.guardandoEsquema = false
    }
  }

  /** Opciones y esquemas frescos; el primer día no puede quedar en el pasado. `esquemaPedido` (`?esquema=`) se carga. */
  async iniciar(esquemaPedido: number | null) {
    const hoy = aDia(new Date())
    if (!this.form.desde || this.form.desde < hoy) this.form.desde = hoy
    try {
      const [o, e] = await Promise.all([fetchOpciones(), fetchEsquemas()])
      this.opciones = o
      this.esquemas = e.items
      this.sinPermiso = !o.puede.crear
      if (esquemaPedido && e.items.some((x) => x.id === esquemaPedido)) this.cargarEsquema(esquemaPedido)
    } catch (e) {
      if (e instanceof HttpError && e.status === 403) this.sinPermiso = true
      else avisos.error(textoDeError(e))
    }
  }
}
