/**
 * La apariencia: el modo (claro, oscuro o el del sistema) y los rasgos del
 * diseño de Mi cuenta → Apariencia (acento, tono, esquinas, densidad…, ver
 * `lib/dominio/apariencia/ajustes.ts`). El modo va como clase de <html>; los
 * rasgos, como parámetros `--ap-*` en su `style`, solo los que no son de
 * fábrica.
 *
 * Se aplica con lo de este equipo (la página lo lee antes de pintar, sin
 * destello: `app.html`) y se guarda también en la cuenta, así sigue a la
 * persona en otro equipo o en la app del teléfono: al entrar, lo de la cuenta
 * gana, salvo que aquí haya un cambio que la cuenta aún no confirmó.
 * Suplantando a alguien, lo que se cambie queda solo en este equipo.
 */
import { request } from '#lib/api/http.ts'
import { fetchCuenta } from '#lib/cuenta/api.ts'
import { conModo, modoDeLaCuenta, type Modo } from '#lib/dominio/apariencia/cuenta.ts'
import { AJUSTES, ajustesDeLaCuenta, esOpcion, conAjustes, deFabrica, iguales, NOMBRES_CSS, normalizar, variablesCss, type Ajustes, type ClaveAjuste } from '#lib/dominio/apariencia/ajustes.ts'
import { esDeNoche } from '#lib/dominio/apariencia/cabina.ts'
import { pintarBarras } from '#lib/pwa/telefono.svelte.ts'
import { resolverColor } from '#lib/ui/colores.ts'
import { antesDeCerrarSesion, sesion } from './sesion.svelte.ts'

export type { Modo }

const CLAVE = 'fdn:modo'
/** Los rasgos elegidos y sus parámetros CSS (estos los aplica `app.html` antes de pintar). */
const RASGOS = 'fdn:apariencia'
const RASGOS_CSS = 'fdn:apariencia-css'
/** Hay un cambio (de modo o de rasgos) que la cuenta aún no confirmó. */
const PENDIENTE = 'fdn:modo-pendiente'
/** Un cambio sale a la cuenta tras este rato sin otro: probar opciones manda uno. */
const ESPERA_MS = 1500

class Apariencia {
  modo = $state<Modo>('sistema')
  ajustes = $state<Ajustes>(deFabrica())
  #consulta: MediaQueryList | null = null
  /** Lo que la cuenta tenía: se reenvía entero para no borrar otras claves. */
  #remota: unknown = null
  #temporizador: ReturnType<typeof setTimeout> | undefined
  #registrado = false
  /**
   * La app de pilotos se lee en una cabina, a pleno sol o de noche: con el
   * modo «Como el equipo» se oscurece de noche (hora de Guatemala) aunque el
   * teléfono siga en claro, y con el contraste de fábrica lo sube. Lo que el
   * piloto elija en Apariencia gana.
   */
  #cabina = $state(false)
  #relojCabina: ReturnType<typeof setInterval> | undefined

  iniciar() {
    const guardado = localStorage.getItem(CLAVE)
    this.modo = guardado === 'claro' || guardado === 'oscuro' ? guardado : 'sistema'
    try {
      this.ajustes = normalizar(JSON.parse(localStorage.getItem(RASGOS) ?? 'null'))
    } catch {
      this.ajustes = deFabrica()
    }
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
    this.#pendiente()
  }

  /** Cambia un rasgo: se ve al instante y se guarda (aquí ya, en la cuenta al rato). */
  cambiarAjuste<K extends ClaveAjuste>(clave: K, valor: Ajustes[K]) {
    if (!esOpcion(clave, valor) || this.ajustes[clave] === valor) return
    this.#rasgos({ ...this.ajustes, [clave]: valor })
    this.#pendiente()
  }

  /** Todo está como se entregó el frontend: «Como el equipo» y los rasgos de fábrica. */
  get porDefecto() {
    return this.modo === 'sistema' && iguales(this.ajustes, deFabrica())
  }

  /**
   * Vuelve todo a como se entregó el frontend: el modo «Como el equipo» y los
   * rasgos de fábrica. Devuelve lo que había, para deshacerlo con `volverA`.
   */
  restablecer(): { modo: Modo; ajustes: Ajustes } | null {
    if (this.porDefecto) return null
    const antes = { modo: this.modo, ajustes: this.ajustes }
    this.volverA({ modo: 'sistema', ajustes: deFabrica() })
    return antes
  }

  /** Pone un modo y unos rasgos de una vez (para deshacer «Valores por defecto»). */
  volverA({ modo, ajustes }: { modo: Modo; ajustes: Ajustes }) {
    if (modo !== this.modo) this.#local(modo)
    if (!iguales(ajustes, this.ajustes)) this.#rasgos(normalizar(ajustes))
    this.#pendiente()
  }

  #pendiente() {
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
    const ajustes = ajustesDeLaCuenta(remota)
    if (ajustes && !iguales(ajustes, this.ajustes)) this.#rasgos(ajustes)
  }

  /** Manda a la cuenta el cambio pendiente, si lo hay. */
  async guardar() {
    clearTimeout(this.#temporizador)
    if (!localStorage.getItem(PENDIENTE) || sesion.suplantando || !sesion.autenticada) return
    const enviado = this.modo
    const rasgos = this.ajustes
    try {
      const r = await request<{ apariencia: unknown }>('/me/apariencia', { method: 'PUT', body: conAjustes(conModo(this.#remota, enviado), rasgos), silent: true, keepalive: true })
      this.#remota = r.apariencia
      if (this.modo === enviado && this.ajustes === rasgos) localStorage.removeItem(PENDIENTE)
    } catch {
      // Queda pendiente: sale con el próximo cambio, al entrar o antes de cerrar sesión.
    }
  }

  /** Encender o apagar la cabina (lo hace el armazón de la app de pilotos). */
  cabina(si: boolean) {
    if (si === this.#cabina) return
    this.#cabina = si
    clearInterval(this.#relojCabina)
    // Cada diez minutos: al anochecer cambia sola, sin recargar.
    if (si) this.#relojCabina = setInterval(() => this.#aplicar(), 10 * 60 * 1000)
    this.#aplicar()
  }

  get oscuro() {
    if (this.modo !== 'sistema') return this.modo === 'oscuro'
    return (this.#cabina && esDeNoche(new Date())) || Boolean(this.#consulta?.matches)
  }

  #local(modo: Modo) {
    this.modo = modo
    if (modo === 'sistema') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, modo)
    this.#aplicar()
  }

  #rasgos(ajustes: Ajustes) {
    this.ajustes = ajustes
    const css = variablesCss(ajustes)
    try {
      if (Object.keys(css).length) {
        localStorage.setItem(RASGOS, JSON.stringify(ajustes))
        localStorage.setItem(RASGOS_CSS, JSON.stringify(css))
      } else {
        localStorage.removeItem(RASGOS)
        localStorage.removeItem(RASGOS_CSS)
      }
    } catch {
      /* sin almacenamiento: vale hasta recargar */
    }
    this.#aplicar()
  }

  #aplicar() {
    const raiz = document.documentElement
    const oscuro = this.oscuro
    raiz.classList.toggle('oscuro', oscuro)
    const css = variablesCss(this.ajustes)
    if (this.#cabina && this.ajustes.contraste === deFabrica().contraste) css['--ap-contraste'] = '1'
    for (const nombre of NOMBRES_CSS) {
      if (nombre in css) raiz.style.setProperty(nombre, css[nombre]!)
      else raiz.style.removeProperty(nombre)
    }
    // La barra del navegador, del color del fondo de la página.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolverColor(getComputedStyle(raiz).backgroundColor) ?? (oscuro ? 'oklch(0.203 0.012 225.9)' : 'oklch(0.965 0.002 165.1)'))
    void pintarBarras(oscuro)
  }
}

export const apariencia = new Apariencia()
