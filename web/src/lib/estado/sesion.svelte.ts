/**
 * La sesión: quién es y su token, guardados en este equipo. Al cambiar de
 * identidad (suplantar, volver) la app se recarga, así no queda en memoria
 * nada del usuario anterior (venta a medias, suscripciones de Mercure).
 *
 * Suplantación: un administrador del sistema entra como otro usuario con un
 * token aparte; su sesión queda en `original` para volver.
 */
import { conectarSesion, request } from '#lib/api/http.ts'
import { loginHacia } from '#lib/dominio/redirect.ts'

interface Guardada {
  user: string
  token: string
  ruta?: string
}

interface Persistida {
  user: string | null
  token: string | null
  original: Guardada | null
}

const CLAVE = 'fdn:sesion'
const antesDeSalir = new Set<() => Promise<unknown> | void>()

/** Lo que debe salir antes de perder el token; devuelve cómo quitarlo. */
export function antesDeCerrarSesion(tarea: () => Promise<unknown> | void): () => void {
  antesDeSalir.add(tarea)
  return () => antesDeSalir.delete(tarea)
}

function leer(): Persistida {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Persistida | null
    if (p && typeof p === 'object') return { user: p.user ?? null, token: p.token ?? null, original: p.original ?? null }
  } catch {
    /* sin sesión */
  }
  return { user: null, token: null, original: null }
}

const rutaActual = () => location.pathname + location.search + location.hash

class Sesion {
  user = $state<string | null>(null)
  token = $state<string | null>(null)
  original = $state<Guardada | null>(null)
  autenticada = $derived(Boolean(this.user && this.token))
  suplantando = $derived(this.original !== null)
  #redirigiendo = false

  iniciar() {
    if (typeof localStorage === 'undefined') return
    Object.assign(this, leer())
    conectarSesion(() => this.token, () => this.noAutorizado())
  }

  #guardar() {
    localStorage.setItem(CLAVE, JSON.stringify({ user: this.user, token: this.token, original: this.original }))
  }

  /** Lanza `HttpError` (401: usuario o contraseña incorrectos) para que el formulario lo muestre. */
  async login(username: string, password: string) {
    const r = await request<{ username: string; token: string }>('/login', {
      method: 'POST',
      body: { username, password },
      skipUnauthorized: true,
    })
    this.user = r.username
    this.token = r.token
    this.#guardar()
  }

  async logout() {
    await Promise.allSettled([...antesDeSalir].map((t) => t()))
    if (this.original) {
      await this.#cerrarSuplantacion()
      this.#volverAOriginal()
    }
    try {
      await request('/logout', { method: 'POST', skipUnauthorized: true })
    } finally {
      this.limpiar()
      location.assign('/login')
    }
  }

  async suplantar(id: number | string, motivo?: string | null) {
    const r = await request<{ username: string; token: string }>(`/usuarios/${id}/suplantar`, { method: 'POST', body: { motivo: motivo ?? null } })
    await Promise.allSettled([...antesDeSalir].map((t) => t()))
    if (!this.original && this.user && this.token) this.original = { user: this.user, token: this.token, ruta: rutaActual() }
    this.user = r.username
    this.token = r.token
    this.#guardar()
    location.assign('/')
  }

  async terminarSuplantacion(destino?: string) {
    if (!this.original) return
    destino ??= this.original.ruta ?? '/'
    await Promise.allSettled([...antesDeSalir].map((t) => t()))
    await this.#cerrarSuplantacion()
    this.#volverAOriginal()
    location.assign(destino)
  }

  async #cerrarSuplantacion() {
    try {
      await request('/suplantacion/salir', { method: 'POST', skipUnauthorized: true })
    } catch {
      /* vencida o ya cerrada: igual se vuelve */
    }
  }

  #volverAOriginal() {
    const propia = this.original
    if (!propia) return
    this.original = null
    this.user = propia.user
    this.token = propia.token
    this.#guardar()
  }

  limpiar() {
    this.user = null
    this.token = null
    this.original = null
    this.#guardar()
  }

  /**
   * Un 401: token vencido o desconocido. Si era el de una suplantación vuelve
   * a la cuenta propia; si no, al login recordando dónde estaba.
   */
  noAutorizado() {
    if (this.#redirigiendo) return
    if (this.original) {
      this.#redirigiendo = true
      this.#volverAOriginal()
      sessionStorage.setItem('fdn:suplantacion-vencida', '1')
      location.assign('/')
      return
    }
    this.limpiar()
    if (location.pathname === '/login') return
    this.#redirigiendo = true
    location.assign(loginHacia(rutaActual()))
  }
}

export const sesion = new Sesion()
