/**
 * Arrastrar los boletos de un asiento a otro, en el mismo croquis o en el
 * otro, con eventos de puntero (ratón, lápiz y táctil). El destino es el
 * asiento bajo el puntero: un elemento con `data-asiento` dentro de uno con
 * `data-lado`. Un gesto que no pasa del umbral es un toque.
 */
import type { Lugar } from '#lib/dominio/traslado/plan.ts'
import type { Lado } from '#lib/dominio/traslado/types.ts'

const UMBRAL_PX = 6

export class Arrastre {
  /** Asiento que se arrastra (null si no se arrastra). */
  arrastrando = $state.raw<Lugar | null>(null)
  /** Asiento bajo el puntero durante el arrastre. */
  sobre = $state.raw<Lugar | null>(null)
  puntero = $state.raw({ x: 0, y: 0 })

  #pendiente: { desde: Lugar; x: number; y: number; id: number } | null = null
  #ultimoFueArrastre = false
  #soltar: (desde: Lugar, hacia: Lugar) => void

  constructor(soltar: (desde: Lugar, hacia: Lugar) => void) {
    this.#soltar = soltar
  }

  #lugarEn(x: number, y: number): Lugar | null {
    const el = document.elementFromPoint(x, y)
    const asiento = Number(el?.closest<HTMLElement>('[data-asiento]')?.dataset.asiento)
    const lado = el?.closest<HTMLElement>('[data-lado]')?.dataset.lado as Lado | undefined
    return lado && Number.isInteger(asiento) && asiento > 0 ? { lado, asiento } : null
  }

  #mover = (e: PointerEvent) => {
    const p = this.#pendiente
    if (!p || e.pointerId !== p.id) return
    if (!this.arrastrando) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < UMBRAL_PX) return
      this.arrastrando = p.desde
    }
    e.preventDefault()
    this.puntero = { x: e.clientX, y: e.clientY }
    this.sobre = this.#lugarEn(e.clientX, e.clientY)
  }

  #soltarPuntero = (e: PointerEvent) => {
    const p = this.#pendiente
    if (!p || e.pointerId !== p.id) return
    const desde = this.arrastrando
    const hacia = desde ? this.#lugarEn(e.clientX, e.clientY) : null
    this.terminar()
    if (!desde) return
    this.#ultimoFueArrastre = true
    // El `click` llega en la misma tarea que el `pointerup`: pasada esta, se olvida.
    setTimeout(() => (this.#ultimoFueArrastre = false))
    if (hacia) this.#soltar(desde, hacia)
  }

  terminar = () => {
    this.#pendiente = null
    this.arrastrando = null
    this.sobre = null
    window.removeEventListener('pointermove', this.#mover)
    window.removeEventListener('pointerup', this.#soltarPuntero)
    window.removeEventListener('pointercancel', this.terminar)
  }

  /** Empieza un posible arrastre (en `pointerdown` sobre un asiento con boletos). */
  iniciar(e: PointerEvent, desde: Lugar) {
    if (e.button !== 0) return
    this.terminar()
    this.#pendiente = { desde, x: e.clientX, y: e.clientY, id: e.pointerId }
    this.puntero = { x: e.clientX, y: e.clientY }
    window.addEventListener('pointermove', this.#mover, { passive: false })
    window.addEventListener('pointerup', this.#soltarPuntero)
    window.addEventListener('pointercancel', this.terminar)
  }

  /** ¿El `click` que llega fue el final de un arrastre? */
  fueArrastre(): boolean {
    const fue = this.#ultimoFueArrastre
    this.#ultimoFueArrastre = false
    return fue
  }
}
