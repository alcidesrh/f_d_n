/**
 * El correo de la sesión: la cuenta y sus contadores, la lista de la vista
 * con sus filtros. Se entera de lo nuevo por el mismo tópico privado del chat
 * (aviso `correo`); sin él, refresca cada minuto.
 */
import { aplicarLocal, SIN_FILTROS } from '#lib/dominio/correo/modelo.ts'
import type { Accion, AvisoCorreo, Estado, Filtros, Resumen, Vista } from '#lib/dominio/correo/tipos.ts'
import * as api from './api.ts'

const RESPALDO_MS = 60_000

class Buzon {
  estado = $state<Estado | null>(null)
  vista = $state<Vista>('entrada')
  filtros = $state<Filtros>({ ...SIN_FILTROS })
  correos = $state.raw<Resumen[]>([])
  mas = $state(false)
  cargando = $state(false)
  listo = $state(false)
  /** Último correo que llegó, para el aviso flotante. */
  entrante = $state<{ id: number; de: string; asunto: string; n: number } | null>(null)

  noLeidos = $derived(this.estado?.carpetas.entrada.noLeidos ?? 0)

  #avisos = 0
  #respaldo: ReturnType<typeof setInterval> | null = null
  #peticion = 0

  async iniciar() {
    if (this.#respaldo) return
    this.#respaldo = setInterval(() => void this.refrescarEstado(true), RESPALDO_MS)
    await this.refrescarEstado(true)
  }

  detener() {
    if (this.#respaldo) clearInterval(this.#respaldo)
    this.#respaldo = null
    this.estado = null
    this.correos = []
    this.listo = false
    this.entrante = null
    this.vista = 'entrada'
    this.filtros = { ...SIN_FILTROS }
  }

  async refrescarEstado(silencioso = false) {
    const e = await api.fetchEstado(silencioso).catch(() => null)
    if (e) this.estado = e
  }

  async cargar(silencioso = false) {
    const n = ++this.#peticion
    if (!silencioso) this.cargando = true
    try {
      const r = await api.fetchCorreos(this.vista, this.filtros, undefined, silencioso)
      if (n !== this.#peticion) return
      this.correos = r.correos
      this.mas = r.mas
      this.listo = true
    } finally {
      if (n === this.#peticion) this.cargando = false
    }
  }

  async cargarMas() {
    const ultimo = this.correos.at(-1)
    if (!this.mas || !ultimo || this.cargando) return
    const n = this.#peticion
    this.cargando = true
    try {
      const r = await api.fetchCorreos(this.vista, this.filtros, ultimo.id, true)
      if (n !== this.#peticion) return
      const ya = new Set(this.correos.map((c) => c.id))
      this.correos = [...this.correos, ...r.correos.filter((c) => !ya.has(c.id))]
      this.mas = r.mas
    } finally {
      this.cargando = false
    }
  }

  ver(v: Vista) {
    if (this.vista !== v) {
      this.vista = v
      this.correos = []
      this.listo = false
    }
    void this.cargar()
  }

  filtrar(cambio: Partial<Filtros>) {
    this.filtros = { ...this.filtros, ...cambio }
    void this.cargar()
  }

  /** Cambia la lista al instante y luego en el servidor; si falla, vuelve a pedirla. */
  async aplicar(ids: number[], accion: Accion) {
    if (!ids.length) return
    this.correos = aplicarLocal(this.correos, ids, accion, this.vista, this.filtros)
    try {
      await api.aplicar(ids, accion)
    } catch (e) {
      void this.cargar(true)
      throw e
    } finally {
      void this.refrescarEstado(true)
    }
  }

  /** Lo leído en el lector: la fila y el contador al día sin pedir la lista. */
  marcarLeidoLocal(id: number) {
    const fila = this.correos.find((c) => c.id === id)
    if (!fila || fila.leido) return
    this.correos = aplicarLocal(this.correos, [id], 'leido', this.vista, { ...this.filtros, noLeidos: false })
    if (this.estado && fila.carpeta === 'entrada') this.estado.carpetas.entrada.noLeidos = Math.max(0, this.estado.carpetas.entrada.noLeidos - 1)
  }

  async vaciarPapelera() {
    await api.vaciarPapelera()
    if (this.vista === 'papelera') this.correos = []
    void this.refrescarEstado(true)
  }

  /** Algo cambió en el buzón: otra pestaña, un correo nuevo, una entrega. */
  alAvisar(aviso: AvisoCorreo) {
    void this.refrescarEstado(true)
    if (this.listo) void this.cargar(true)
    if (aviso.nuevo) this.entrante = { id: aviso.nuevo, de: aviso.de ?? '', asunto: aviso.asunto ?? '', n: ++this.#avisos }
  }
}

export const correo = new Buzon()
