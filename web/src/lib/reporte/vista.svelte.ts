/**
 * La vista previa de un reporte: con cada query válida nueva consulta las
 * cifras (con una espera corta, para no consultar en cada tecla) y descarta
 * las respuestas que llegan tarde. Sin query, se vacía.
 */
import { textoDeError } from '#lib/api/http.ts'

export class VistaPrevia<T> {
  datos = $state.raw<T | null>(null)
  cargando = $state(false)
  error = $state<string | null>(null)

  #vuelta = 0
  #espera: ReturnType<typeof setTimeout> | undefined
  #ultima: string | null = null

  constructor(private readonly cargar: (query: string) => Promise<T>, private readonly ms = 350) {}

  consultar(query: string | null): void {
    if (query === this.#ultima) return
    this.#ultima = query
    clearTimeout(this.#espera)
    const mia = ++this.#vuelta
    this.error = null
    if (!query) {
      this.datos = null
      this.cargando = false
      return
    }
    this.cargando = true
    this.#espera = setTimeout(async () => {
      try {
        const r = await this.cargar(query)
        if (mia === this.#vuelta) this.datos = r
      } catch (e) {
        if (mia === this.#vuelta) {
          this.datos = null
          this.error = textoDeError(e) || 'No se pudo consultar el reporte.'
        }
      } finally {
        if (mia === this.#vuelta) this.cargando = false
      }
    }, this.ms)
  }

  /** Vuelve a consultar la misma query (después de un error). */
  reintentar(): void {
    const q = this.#ultima
    this.#ultima = null
    this.consultar(q)
  }

  detener(): void {
    clearTimeout(this.#espera)
    this.#vuelta++
  }
}
