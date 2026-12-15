/**
 * El chat de la sesión: bandeja, mensajes por canal, la conversación en
 * pantalla y los avisos en vivo por el tópico privado de Mercure. Sin Mercure
 * la bandeja y la conversación abierta se refrescan cada `RESPALDO_MS`.
 *
 * Por el mismo tópico llegan los avisos de acceso y de autorizaciones: este
 * estado los reparte, por eso arranca con el armazón de la app y no con la
 * pantalla del chat.
 */
import { suscribir } from '#lib/api/mercure.ts'
import { antesDeCerrarSesion } from '#lib/estado/sesion.svelte.ts'
import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
import { aplicarAviso, aplicarPresencia, noLeidosAvisos, ordenarBandeja, ordenarContactos, totalNoLeidos, ultimo, unir } from '#lib/dominio/chat/modelo.ts'
import type { Aviso, Canal, Destinos, Mensaje, ModoGrupo, Perfil, Recurso, Referencia } from '#lib/dominio/chat/tipos.ts'
import { acceso } from '#lib/estado/acceso.svelte.ts'
import { correo } from '#lib/correo/estado.svelte.ts'
import type { AvisoCorreo } from '#lib/dominio/correo/tipos.ts'
import * as api from './api.ts'

const RESPALDO_MS = 30_000
const REINTENTO_MS = 15_000
/** Cada cuánto se avisa que seguimos aquí (y se pregunta quién está en línea). */
const LATIDO_MS = 30_000
/** Tamaño de página del backend: menos que esto quiere decir que no hay más antiguos. */
const PAGINA = 40

export interface Entrante {
  canal: number
  autor: Perfil | null
  extracto: string
  n: number
}

const nuevaConexion = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const extractoPropio = (m: Mensaje) => m.texto || (m.archivos.length ? (m.archivos.every((a) => a.imagen) ? 'Foto' : 'Archivo') : 'Compartió registros')

class Chat {
  yo = $state<Perfil | null>(null)
  canales = $state<Canal[]>([])
  mensajes = $state<Record<number, Mensaje[]>>({})
  /** Canales sin mensajes más antiguos por cargar. */
  completos = $state<Record<number, boolean>>({})
  contactos = $state.raw<Perfil[] | null>(null)
  recursos = $state.raw<Recurso[] | null>(null)
  /** La conversación en pantalla: lo que llega a ella queda leído. */
  activo = $state<number | null>(null)
  listo = $state(false)
  enVivo = $state(false)
  /** De los usuarios que conozco, los que tienen la app abierta. */
  enLinea = $state.raw<number[]>([])
  /** Personas que fijé: van primero en la bandeja y en las listas. */
  fijados = $state.raw<number[]>([])
  /** El último mensaje ajeno que llegó fuera de la conversación en pantalla. */
  entrante = $state<Entrante | null>(null)

  noLeidos = $derived(totalNoLeidos(this.canales))
  /** Avisos automáticos sin leer (canal `sistema`). */
  noLeidosAvisos = $derived(noLeidosAvisos(this.canales))
  /** Lo sin leer entre personas y grupos. */
  noLeidosConversaciones = $derived(this.noLeidos - this.noLeidosAvisos)
  canalAvisos = $derived(this.canales.find((c) => c.tipo === 'sistema')?.id ?? null)
  bandeja = $derived(ordenarBandeja(this.canales, this.fijados, this.enLinea))
  contactosOrdenados = $derived(this.contactos ? ordenarContactos(this.contactos, this.fijados, this.enLinea) : null)

  #conexion = nuevaConexion()
  #latido: ReturnType<typeof setInterval> | null = null
  #respaldo: ReturnType<typeof setInterval> | null = null
  #reintento: ReturnType<typeof setTimeout> | null = null
  #desuscribir: (() => void) | null = null
  #avisos = 0

  canal = (id: number) => this.canales.find((c) => c.id === id) ?? null
  estaEnLinea = (usuario: number) => this.enLinea.includes(usuario)

  #visible = () => typeof document === 'undefined' || document.visibilityState === 'visible'
  #leyendo = () => (this.#visible() ? this.activo : null)

  /** Los usuarios cuya presencia se muestra: contactos y miembros de mis canales. */
  #conocidos() {
    const ids = new Set<number>(this.contactos?.map((p) => p.id))
    for (const c of this.canales) {
      if (c.contacto) ids.add(c.contacto.id)
      for (const m of c.miembros) ids.add(m.id)
    }
    ids.delete(this.yo?.id ?? 0)
    return [...ids]
  }

  async #latir() {
    const r = await api.latir(this.#conexion, this.#conocidos()).catch(() => null)
    if (r) this.enLinea = r.enLinea
  }

  #alVolver = () => {
    if (!this.#visible()) return
    void this.#latir()
    if (this.activo) void this.leer(this.activo)
  }

  #alIrse = () => void api.salirDeLinea(this.#conexion)

  #conLogout = false

  async iniciar() {
    if (this.#respaldo || typeof document === 'undefined') return
    if (!this.#conLogout) {
      this.#conLogout = true
      antesDeCerrarSesion(() => this.salirDeLinea())
    }
    document.addEventListener('visibilitychange', this.#alVolver)
    window.addEventListener('pagehide', this.#alIrse)
    this.#respaldo = setInterval(() => {
      if (this.enVivo) return
      void this.refrescar(true)
      if (this.activo) void this.#traerNuevos(this.activo)
    }, RESPALDO_MS)
    this.#latido = setInterval(() => void this.#latir(), LATIDO_MS)
    await this.refrescar()
    void this.#conectar()
    void this.#latir()
  }

  /** Deja de figurar en línea. Al cerrar sesión va antes del logout: después el token ya no sirve. */
  async salirDeLinea() {
    if (!this.#latido) return
    clearInterval(this.#latido)
    this.#latido = null
    if (this.yo) await api.salirDeLinea(this.#conexion)
  }

  detener() {
    void this.salirDeLinea()
    this.#desuscribir?.()
    this.#desuscribir = null
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.#alVolver)
      window.removeEventListener('pagehide', this.#alIrse)
    }
    if (this.#respaldo) clearInterval(this.#respaldo)
    if (this.#reintento) clearTimeout(this.#reintento)
    this.#respaldo = this.#reintento = null
    this.yo = null
    this.canales = []
    this.mensajes = {}
    this.completos = {}
    this.contactos = null
    this.recursos = null
    this.activo = null
    this.entrante = null
    this.enLinea = []
    this.fijados = []
    this.listo = this.enVivo = false
    this.#conexion = nuevaConexion()
  }

  async #conectar() {
    this.#desuscribir?.()
    try {
      const { token, topico } = await api.fetchToken()
      this.#desuscribir = suscribir(topico, (d) => void this.#recibir(d as Aviso), {
        token,
        alCerrarse: () => {
          this.enVivo = false
          this.#reintento = setTimeout(() => void this.#conectar(), REINTENTO_MS)
        },
      })
      this.enVivo = true
      // Pudo perderse algo mientras estaba cortado.
      void this.refrescar(true)
    } catch {
      this.enVivo = false
    }
  }

  async refrescar(silencioso = false) {
    const bandeja = await api.fetchBandeja(silencioso).catch(() => null)
    if (!bandeja) return
    this.yo = bandeja.yo
    this.canales = bandeja.canales
    this.fijados = bandeja.fijados
    this.listo = true
  }

  async #recibir(aviso: Aviso | { tipo: string }) {
    if (!aviso || typeof aviso !== 'object') return
    // Por el mismo tópico llegan los avisos del correo.
    if (aviso.tipo === 'correo') return correo.alAvisar(aviso as AvisoCorreo)
    const a = aviso as Aviso
    switch (a.tipo) {
      case 'acceso':
        void acceso.cargar()
        return
      case 'autorizacion':
        autorizaciones.alAvisar()
        return
      case 'presencia':
        this.enLinea = aplicarPresencia(this.enLinea, a.usuario, a.enLinea)
        return
      case 'mensaje':
      case 'leido':
      case 'canal':
      case 'cambio':
        break
      default:
        return
    }
    const despues = aplicarAviso(this.canales, a, this.yo?.id ?? null, this.#leyendo())
    if (despues) this.canales = despues
    else await this.refrescar(true)
    if (a.tipo === 'cambio') {
      if (this.mensajes[a.canal]) await this.#releer(a.canal, a.mensaje)
      return
    }
    if (a.tipo !== 'mensaje') return
    if (this.mensajes[a.canal]) await this.#traerNuevos(a.canal)
    if (a.autor?.id === this.yo?.id) return
    if (a.canal === this.#leyendo()) void this.leer(a.canal)
    else this.entrante = { canal: a.canal, autor: a.autor, extracto: a.extracto, n: ++this.#avisos }
  }

  async #traerNuevos(id: number) {
    const actuales = this.mensajes[id] ?? []
    const nuevos = await api.fetchMensajes(id, { despues: ultimo(actuales)?.id }).catch(() => [])
    if (nuevos.length) this.mensajes[id] = unir(this.mensajes[id] ?? [], nuevos)
  }

  /** Vuelve a traer mensajes que cambiaron (eliminados), con la página que termina en `mensaje`. */
  async #releer(id: number, mensaje: number) {
    const pagina = await api.fetchMensajes(id, { antes: mensaje + 1 }).catch(() => [])
    const cambiados = pagina.filter((m) => this.mensajes[id]?.some((x) => x.id === m.id))
    if (cambiados.length) this.mensajes[id] = unir(this.mensajes[id] ?? [], cambiados)
  }

  /** Trae los últimos mensajes del canal (o los nuevos, si ya los tenía) sin marcarlo leído. */
  async cargar(id: number) {
    if (!this.canal(id)) await this.refrescar(true)
    if (!this.mensajes[id]) {
      const primeros = await api.fetchMensajes(id)
      this.mensajes[id] = primeros
      this.completos[id] = primeros.length < PAGINA
    } else {
      await this.#traerNuevos(id)
    }
  }

  /** Pone el canal en pantalla, trae sus mensajes y lo marca leído. */
  async abrir(id: number) {
    this.activo = id
    await this.cargar(id)
    if (this.entrante?.canal === id) this.entrante = null
    await this.leer(id)
  }

  cerrar(id: number) {
    if (this.activo === id) this.activo = null
  }

  async cargarAnteriores(id: number) {
    const primero = this.mensajes[id]?.[0]
    if (!primero || this.completos[id]) return
    const previos = await api.fetchMensajes(id, { antes: primero.id })
    this.completos[id] = previos.length < PAGINA
    this.mensajes[id] = unir(previos, this.mensajes[id] ?? [])
  }

  async leer(id: number) {
    const c = this.canal(id)
    const hasta = ultimo(this.mensajes[id] ?? [])?.id ?? c?.ultimo?.id
    if (!hasta || !c || (c.noLeidos === 0 && c.leidoHasta >= hasta)) return
    c.noLeidos = 0
    c.leidoHasta = hasta
    await api.marcarLeido(id, hasta).catch(() => undefined)
  }

  async enviar(id: number, envio: api.Envio) {
    const m = await api.escribir(id, envio)
    this.mensajes[id] = unir(this.mensajes[id] ?? [], [m])
    const c = this.canal(id)
    if (c) {
      const actualizado = { ...c, actividad: m.fecha, leidoHasta: m.id, ultimo: { id: m.id, autor: m.autor?.id ?? null, extracto: extractoPropio(m), fecha: m.fecha } }
      this.canales = [actualizado, ...this.canales.filter((x) => x.id !== id)]
    }
    return m
  }

  async cargarRecursos() {
    this.recursos ??= await api.fetchRecursos()
    return this.recursos
  }

  async cargarContactos() {
    this.contactos ??= await api.fetchContactos()
    void this.#latir()
    return this.contactos
  }

  /** Fija o quita a una persona: se ve al instante y vuelve atrás si el servidor lo rechaza. */
  async fijar(usuario: number, fijado: boolean) {
    const anterior = this.fijados
    const sin = anterior.filter((id) => id !== usuario)
    this.fijados = fijado ? [...sin, usuario] : sin
    try {
      const r = fijado ? await api.fijarContacto(usuario) : await api.desfijarContacto(usuario)
      this.fijados = r.fijados
    } catch (e) {
      this.fijados = anterior
      throw e
    }
  }

  async fijarGrupo(id: number, fijado: boolean) {
    const marcar = (valor: boolean) => (this.canales = this.canales.map((c) => (c.id === id ? { ...c, fijado: valor } : c)))
    marcar(fijado)
    try {
      marcar((fijado ? await api.fijarGrupo(id) : await api.desfijarGrupo(id)).fijado)
    } catch (e) {
      marcar(!fijado)
      throw e
    }
  }

  /** La conversación directa con alguien (la crea si no existe); devuelve su id. */
  async directo(usuario: number) {
    const existente = this.canales.find((c) => c.tipo === 'directo' && c.contacto?.id === usuario)
    if (existente) return existente.id
    const nuevo = await api.abrirDirecto(usuario)
    this.canales = [nuevo, ...this.canales]
    return nuevo.id
  }

  async grupo(nombre: string, miembros: number[], modo: ModoGrupo = 'abierto') {
    const nuevo = await api.crearGrupo(nombre, miembros, modo)
    this.canales = [nuevo, ...this.canales]
    return nuevo.id
  }

  /** Guarda el grupo; conserva lo que la bandeja sabe y el servidor no devuelve (no leídos, último). */
  async editarGrupo(id: number, edicion: api.EdicionGrupo) {
    const actualizado = await api.editarGrupo(id, edicion)
    this.canales = this.canales.map((c) => (c.id === id ? { ...actualizado, noLeidos: c.noLeidos, ultimo: c.ultimo } : c))
  }

  /** Deja el grupo; devuelve si sigue en él por un grupo miembro. */
  async salirDeGrupo(id: number) {
    const { sigue } = await api.salirDeGrupo(id)
    if (sigue) await this.refrescar(true)
    else {
      this.canales = this.canales.filter((c) => c.id !== id)
      delete this.mensajes[id]
      if (this.activo === id) this.activo = null
    }
    return sigue
  }

  async fotoGrupo(id: number, imagen: Blob | null, nombre = 'foto.jpg') {
    const actualizado = imagen ? await api.subirFotoGrupo(id, imagen, nombre) : await api.quitarFotoGrupo(id)
    this.canales = this.canales.map((c) => (c.id === id ? { ...c, foto: actualizado.foto } : c))
  }

  async reenviar(mensaje: number, destinos: Destinos) {
    const r = await api.reenviar(mensaje, destinos)
    await this.#trasCompartir(r.canales)
    return r.canales
  }

  async eliminar(mensaje: Mensaje) {
    const m = await api.eliminarMensaje(mensaje.id)
    this.mensajes[m.canal] = unir(this.mensajes[m.canal] ?? [], [m])
    if (this.canal(m.canal)?.ultimo?.id === m.id) await this.refrescar(true)
  }

  async compartir(destinos: Destinos, adjuntos: Referencia[], texto = '') {
    const r = await api.compartir(destinos, adjuntos, texto)
    await this.#trasCompartir(r.canales)
    return r.canales
  }

  async #trasCompartir(canales: number[]) {
    await this.refrescar(true)
    for (const id of canales) if (this.mensajes[id]) await this.#traerNuevos(id)
  }
}

export const chat = new Chat()
