/**
 * Una línea de tiempo mínima (en lugar de GSAP): tramos que empiezan en un
 * segundo dado y duran lo suyo, sobre un reloj que se puede pausar. Cada
 * cuadro (requestAnimationFrame) llama a cada tramo con su avance de 0 a 1 ya
 * suavizado; al pasar el último, `alTerminar`. Con la pestaña oculta el
 * navegador no da cuadros: no gasta.
 */
export type Suavizado = (t: number) => number

export const lineal: Suavizado = (t) => t
/** Como `power1.out` de GSAP. */
export const salida: Suavizado = (t) => 1 - (1 - t) * (1 - t)
/** Como `power1.inOut` de GSAP. */
export const entradaSalida: Suavizado = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))

interface Tramo {
  inicio: number
  duracion: number
  suavizado: Suavizado
  aplicar: (avance: number) => void
}

/** El reloj y los cuadros: inyectables para probar sin navegador. */
export interface Motor {
  ahora(): number
  cuadro(f: () => void): number
  cancelar(id: number): void
}

const navegador: Motor = {
  ahora: () => performance.now(),
  cuadro: (f) => requestAnimationFrame(f),
  cancelar: (id) => cancelAnimationFrame(id),
}

export class LineaTiempo {
  private readonly tramos: Tramo[] = []
  /** Segundos transcurridos cuando se pausó (o al empezar). */
  private acumulado = 0
  private desde: number | null = null
  private pedido: number | null = null
  private terminada = false

  constructor(
    private readonly alTerminar: () => void = () => {},
    private readonly motor: Motor = navegador,
  ) {}

  /** Un tramo de `duracion` segundos que empieza en el segundo `inicio`. */
  tramo(inicio: number, duracion: number, aplicar: (avance: number) => void, suavizado: Suavizado = lineal): this {
    this.tramos.push({ inicio, duracion, suavizado, aplicar })
    return this
  }

  /** La opacidad de los elementos de `de` a `a`. */
  opacidad(elementos: ReadonlyArray<HTMLElement | SVGElement>, de: number, a: number, inicio: number, duracion: number, suavizado: Suavizado = salida): this {
    for (const el of elementos) el.style.opacity = String(de)
    return this.tramo(inicio, duracion, (t) => {
      for (const el of elementos) el.style.opacity = String(de + (a - de) * t)
    }, suavizado)
  }

  get fin(): number {
    return Math.max(0, ...this.tramos.map((t) => t.inicio + t.duracion))
  }

  iniciar(): this {
    this.reanudar()
    return this
  }

  pausar(): void {
    if (this.desde === null) return
    this.acumulado = this.transcurrido()
    this.desde = null
    if (this.pedido !== null) this.motor.cancelar(this.pedido)
    this.pedido = null
  }

  reanudar(): void {
    if (this.desde !== null || this.terminada) return
    this.desde = this.motor.ahora()
    this.pedir()
  }

  detener(): void {
    this.pausar()
    this.terminada = true
  }

  private transcurrido(): number {
    return this.acumulado + (this.desde === null ? 0 : (this.motor.ahora() - this.desde) / 1000)
  }

  private pedir(): void {
    this.pedido = this.motor.cuadro(() => this.avanzar())
  }

  private avanzar(): void {
    this.pedido = null
    const s = this.transcurrido()
    for (const t of this.tramos) {
      if (s < t.inicio) continue
      const f = t.duracion > 0 ? Math.min(1, (s - t.inicio) / t.duracion) : 1
      t.aplicar(t.suavizado(f))
    }
    if (s >= this.fin) {
      this.terminada = true
      this.desde = null
      this.alTerminar()
      return
    }
    this.pedir()
  }
}
