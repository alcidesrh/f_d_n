/**
 * Claro, oscuro o el del sistema. Se aplica con lo de este equipo (la página
 * lo lee antes de pintar, sin destello) y se guarda también en la cuenta, así
 * sigue a la persona en otro equipo o en la app del teléfono: al entrar, lo de
 * la cuenta gana, salvo que aquí haya un cambio que la cuenta aún no
 * confirmó. Suplantando a alguien, lo que se cambie queda solo en este equipo.
 */
import { request } from '#lib/api/http.ts'
import { fetchCuenta } from '#lib/cuenta/api.ts'
import { conModo, modoDeLaCuenta, type Modo } from '#lib/dominio/apariencia/cuenta.ts'
import { antesDeCerrarSesion, sesion } from './sesion.svelte.ts'

export type { Modo }

const CLAVE = 'fdn:modo'
const PENDIENTE = 'fdn:modo-pendiente'
/** Un cambio sale a la cuenta tras este rato sin otro: probar opciones manda uno. */
const ESPERA_MS = 1500

class Apariencia {
  modo = $state<Modo>('sistema')
  #consulta: MediaQueryList | null = null
  /** Lo que la cuenta tenía: se reenvía entero para no borrar otras claves. */
  #remota: unknown = null
  #temporizador: ReturnType<typeof setTimeout> | undefined
  #registrado = false

  iniciar() {
    const guardado = localStorage.getItem(CLAVE)
    this.modo = guardado === 'claro' || guardado === 'oscuro' ? guardado : 'sistema'
    this.#consulta = matchMedia('(prefers-color-scheme: dark)')
    this.#consulta.addEventListener('change', () => this.#aplicar())
    this.#aplicar()
    if (!this.#registrado) {
      this.#registrado = true
      antesDeCerrarSesion(() => this.guardar())
    }
  }

  cambiar(modo: Modo) {
    if (modo === this.modo) return
    this.#local(modo)
    if (sesion.suplantando || !sesion.autenticada) return
    localStorage.setItem(PENDIENTE, '1')
    clearTimeout(this.#temporizador)
    this.#temporizador = setTimeout(() => void this.guardar(), ESPERA_MS)
  }

  /** Al entrar: trae lo de la cuenta y lo aplica, o sube el cambio pendiente. */
  async sincronizar() {
    if (!sesion.autenticada) return
    try {
      const cuenta = await fetchCuenta()
      this.recibir(cuenta.apariencia)
    } catch {
      // Sin red queda lo de este equipo; se intenta otra vez al próximo cambio.
    }
  }

  recibir(remota: unknown) {
    this.#remota = remota
    if (localStorage.getItem(PENDIENTE)) return void this.guardar()
    const modo = modoDeLaCuenta(remota)
    if (modo && modo !== this.modo) this.#local(modo)
  }

  /** Manda a la cuenta el cambio pendiente, si lo hay. */
  async guardar() {
    clearTimeout(this.#temporizador)
    if (!localStorage.getItem(PENDIENTE) || sesion.suplantando || !sesion.autenticada) return
    const enviado = this.modo
    try {
      const r = await request<{ apariencia: unknown }>('/me/apariencia', { method: 'PUT', body: conModo(this.#remota, enviado), silent: true, keepalive: true })
      this.#remota = r.apariencia
      if (this.modo === enviado) localStorage.removeItem(PENDIENTE)
    } catch {
      // Queda pendiente: sale con el próximo cambio, al entrar o antes de cerrar sesión.
    }
  }

  get oscuro() {
    return this.modo === 'oscuro' || (this.modo === 'sistema' && Boolean(this.#consulta?.matches))
  }

  #local(modo: Modo) {
    this.modo = modo
    if (modo === 'sistema') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, modo)
    this.#aplicar()
  }

  #aplicar() {
    const oscuro = this.oscuro
    document.documentElement.classList.toggle('oscuro', oscuro)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#11181B' : '#F2F4F3')
  }
}

export const apariencia = new Apariencia()
