/** Claro, oscuro o el del sistema; se guarda en este equipo (la página lo lee antes de pintar). */
export type Modo = 'claro' | 'oscuro' | 'sistema'

const CLAVE = 'fdn:modo'

class Apariencia {
  modo = $state<Modo>('sistema')
  #consulta: MediaQueryList | null = null

  iniciar() {
    const guardado = localStorage.getItem(CLAVE)
    this.modo = guardado === 'claro' || guardado === 'oscuro' ? guardado : 'sistema'
    this.#consulta = matchMedia('(prefers-color-scheme: dark)')
    this.#consulta.addEventListener('change', () => this.#aplicar())
    this.#aplicar()
  }

  cambiar(modo: Modo) {
    this.modo = modo
    if (modo === 'sistema') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, modo)
    this.#aplicar()
  }

  get oscuro() {
    return this.modo === 'oscuro' || (this.modo === 'sistema' && Boolean(this.#consulta?.matches))
  }

  #aplicar() {
    const oscuro = this.oscuro
    document.documentElement.classList.toggle('oscuro', oscuro)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#11181B' : '#F2F4F3')
  }
}

export const apariencia = new Apariencia()
