/**
 * Arrastrar los boletos de un asiento a otro, en el mismo croquis o en el
 * otro, con eventos de puntero (ratón, lápiz y táctil). El destino es el
 * asiento bajo el puntero: un elemento con `data-asiento` dentro de uno con
 * `data-lado`. Un gesto que no pasa del umbral es un clic.
 */
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import type { Lado } from '@/core/traslado/types'
import type { Lugar } from '@/core/traslado/plan'

const UMBRAL_PX = 6

export function useArrastre(soltar: (desde: Lugar, hacia: Lugar) => void) {
  /** Asiento que se arrastra (null si no se arrastra). */
  const arrastrando = shallowRef<Lugar | null>(null)
  /** Asiento bajo el puntero durante el arrastre. */
  const sobre = ref<Lugar | null>(null)
  const puntero = ref({ x: 0, y: 0 })

  let pendiente: { desde: Lugar; x: number; y: number; id: number } | null = null
  let ultimoFueArrastre = false

  function lugarEn(x: number, y: number): Lugar | null {
    const el = document.elementFromPoint(x, y)
    const asiento = Number(el?.closest<HTMLElement>('[data-asiento]')?.dataset.asiento)
    const lado = el?.closest<HTMLElement>('[data-lado]')?.dataset.lado as Lado | undefined
    return lado && Number.isInteger(asiento) && asiento > 0 ? { lado, asiento } : null
  }

  function onMove(e: PointerEvent) {
    if (!pendiente || e.pointerId !== pendiente.id) return
    if (!arrastrando.value) {
      if (Math.hypot(e.clientX - pendiente.x, e.clientY - pendiente.y) < UMBRAL_PX) return
      arrastrando.value = pendiente.desde
    }
    e.preventDefault()
    puntero.value = { x: e.clientX, y: e.clientY }
    sobre.value = lugarEn(e.clientX, e.clientY)
  }

  function onUp(e: PointerEvent) {
    if (!pendiente || e.pointerId !== pendiente.id) return
    const desde = arrastrando.value
    const hacia = desde ? lugarEn(e.clientX, e.clientY) : null
    terminar()
    if (!desde) return
    ultimoFueArrastre = true
    // El `click` llega en la misma tarea que el `pointerup`: pasada esta, se olvida.
    setTimeout(() => (ultimoFueArrastre = false))
    if (hacia) soltar(desde, hacia)
  }

  function terminar() {
    pendiente = null
    arrastrando.value = null
    sobre.value = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', terminar)
  }

  /** Empieza un posible arrastre (en `pointerdown` sobre un asiento con boletos). */
  function iniciar(e: PointerEvent, desde: Lugar) {
    if (e.button !== 0) return
    terminar()
    pendiente = { desde, x: e.clientX, y: e.clientY, id: e.pointerId }
    puntero.value = { x: e.clientX, y: e.clientY }
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', terminar)
  }

  /** ¿El `click` que llega fue el final de un arrastre? */
  function fueArrastre(): boolean {
    const fue = ultimoFueArrastre
    ultimoFueArrastre = false
    return fue
  }

  onBeforeUnmount(terminar)

  return { arrastrando, sobre, puntero, iniciar, fueArrastre }
}
