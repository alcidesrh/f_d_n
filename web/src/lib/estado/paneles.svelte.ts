/**
 * Las dos barras laterales del personal en pantalla ancha: el menú de la
 * izquierda y la administración de la derecha. Cada una recuerda su modo
 * (y el anterior) por usuario en este equipo. La derecha empieza oculta si no
 * caben las dos sin dejar al contenido sin ancho; la sección abierta de cada
 * una no se recuerda: entra cerrada, salvo la de la pantalla actual.
 */
import { cambiarModo, leerEstado, volver, type EstadoPanel, type ModoPanel } from '#lib/dominio/paneles/modos.ts'
import { sesion } from '#lib/estado/sesion.svelte.ts'

export type Lado = 'izquierda' | 'derecha'

/** Desde aquí las dos abiertas le dejan al contenido al menos unos 1000px. */
const CABEN_LAS_DOS = '(min-width: 96rem)'

class Panel {
  #estado = $state<EstadoPanel>({ modo: 'abierto', previo: 'mini' })
  #usuario: string | null = null
  /** La sección (menú) abierta; como mucho una. */
  seccion = $state<number | null>(null)

  constructor(readonly lado: Lado) {
    if (typeof localStorage !== 'undefined') this.cargar()
  }

  get modo(): ModoPanel {
    return this.#estado.modo
  }
  get previo(): ModoPanel {
    return this.#estado.previo
  }

  #clave(u: string) {
    return `fdn:panel.${this.lado}:${u}`
  }

  #inicial(): EstadoPanel {
    const caben = typeof matchMedia !== 'function' || matchMedia(CABEN_LAS_DOS).matches
    return this.lado === 'derecha' && !caben ? { modo: 'cerrado', previo: 'abierto' } : { modo: 'abierto', previo: 'mini' }
  }

  /** Lee lo guardado del usuario; con el mismo usuario, no hace nada (fuera de un `$derived`). */
  cargar() {
    const u = sesion.user ?? ''
    if (this.#usuario === u) return
    this.#usuario = u
    let guardado: unknown = null
    try {
      guardado = JSON.parse(localStorage.getItem(this.#clave(u)) ?? 'null')
    } catch {
      /* sin almacenamiento */
    }
    this.#estado = leerEstado(guardado, this.#inicial())
  }

  #guardar() {
    try {
      localStorage.setItem(this.#clave(this.#usuario ?? ''), JSON.stringify(this.#estado))
    } catch {
      /* sin almacenamiento: solo no se recuerda */
    }
  }

  cambiar(modo: ModoPanel) {
    this.cargar()
    this.#estado = cambiarModo(this.#estado, modo)
    this.#guardar()
  }

  /** Desde oculta, al modo que tenía. */
  volver() {
    this.cargar()
    this.#estado = volver(this.#estado)
    this.#guardar()
  }
}

export const paneles = { izquierda: new Panel('izquierda'), derecha: new Panel('derecha') }
