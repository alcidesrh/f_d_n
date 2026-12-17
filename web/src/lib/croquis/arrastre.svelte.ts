/**
 * Arrastrar piezas del editor de croquis con eventos de puntero (ratón,
 * lápiz y táctil). El destino es la celda bajo el puntero, un elemento con
 * `data-celda`; fuera de toda celda, `null`. Un gesto que no pasa del umbral
 * es un toque y no cuenta como arrastre.
 */
const UMBRAL_PX = 5

export class ArrastreCeldas<T> {
  /** Lo que se arrastra (null si no se arrastra). */
  arrastrando = $state.raw<T | null>(null)
  /** Celda bajo el puntero durante el arrastre. */
  sobre = $state.raw<string | null>(null)
  puntero = $state.raw({ x: 0, y: 0 })

  #pendiente: { carga: T; x: number; y: number; id: number } | null = null
  #ultimoFueArrastre = false
  #soltar: (carga: T, celda: string | null) => void

  constructor(soltar: (carga: T, celda: string | null) => void) {
    this.#soltar = soltar
  }

  #celdaEn = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-celda]')?.dataset.celda ?? null

  #mover = (e: PointerEvent) => {
    const p = this.#pendiente
    if (!p || e.pointerId !== p.id) return
    if (!this.arrastrando) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < UMBRAL_PX) return
      this.arrastrando = p.carga
    }
    e.preventDefault()
    this.puntero = { x: e.clientX, y: e.clientY }
    this.sobre = this.#celdaEn(e.clientX, e.clientY)
  }

  #arriba = (e: PointerEvent) => {
    const p = this.#pendiente
    if (!p || e.pointerId !== p.id) return
    const carga = this.arrastrando
    const celda = carga ? this.#celdaEn(e.clientX, e.clientY) : null
    this.terminar()
    if (carga === null) return
    this.#ultimoFueArrastre = true
    // El `click` llega en la misma tarea que el `pointerup`: pasada esta, se olvida.
    setTimeout(() => (this.#ultimoFueArrastre = false))
    this.#soltar(carga, celda)
  }

  terminar = () => {
    this.#pendiente = null
    this.arrastrando = null
    this.sobre = null
    window.removeEventListener('pointermove', this.#mover)
    window.removeEventListener('pointerup', this.#arriba)
    window.removeEventListener('pointercancel', this.terminar)
  }

  /** Empieza un posible arrastre (en `pointerdown`). */
  iniciar(e: PointerEvent, carga: T) {
    if (e.button !== 0) return
    this.terminar()
    this.#pendiente = { carga, x: e.clientX, y: e.clientY, id: e.pointerId }
    this.puntero = { x: e.clientX, y: e.clientY }
    window.addEventListener('pointermove', this.#mover, { passive: false })
    window.addEventListener('pointerup', this.#arriba)
    window.addEventListener('pointercancel', this.terminar)
  }

  /** ¿El `click` que llega fue el final de un arrastre? */
  fueArrastre(): boolean {
    const fue = this.#ultimoFueArrastre
    this.#ultimoFueArrastre = false
    return fue
  }
}
