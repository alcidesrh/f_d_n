/**
 * El movimiento de las barras laterales: el mismo paso para el ancho de la
 * barra (CSS, `ease-panel mov-300`), lo que se reacomoda dentro y los botones
 * de la cabecera que aparecen al ocultarla, para que todo llegue a la vez.
 * Como en el frontend anterior, lo regula solo «Animaciones» de Apariencia
 * (`duracionPanel`), no la preferencia de menos movimiento del sistema.
 */
import { tick } from 'svelte'
import { circOut } from 'svelte/easing'
import type { TransitionConfig } from 'svelte/transition'
import { duracion } from './arbol.ts'

/** Lo que dura el paso de un modo a otro, antes del factor de «Animaciones». */
export const PASO_PANEL = 300
/** La duración de un movimiento de las barras: solo la escala «Animaciones» (cero la apaga). */
export const duracionPanel = (ms: number) => duracion(ms, { soloApariencia: true })
/** `--ease-panel` de app.css, para las animaciones hechas desde aquí. */
export const CURVA_PANEL = 'cubic-bezier(0.075, 0.82, 0.165, 1)'

/**
 * Cambia la estructura (`cambiar`) y lleva cada pieza marcada con
 * `data-flip="nombre"` desde donde estaba hasta su nuevo sitio, sin saltos;
 * las marcadas con `data-aparece` entran con un fundido.
 */
export async function reacomodar(raiz: HTMLElement, cambiar: () => void, ms = duracionPanel(PASO_PANEL)): Promise<void> {
  const piezas = () => [...raiz.querySelectorAll<HTMLElement>('[data-flip]')]
  const antes = new Map(piezas().map((e) => [e.dataset.flip, e.getBoundingClientRect()]))
  cambiar()
  await tick()
  if (!ms || typeof raiz.animate !== 'function') return
  for (const e of piezas()) {
    const a = antes.get(e.dataset.flip)
    if (!a) continue
    const b = e.getBoundingClientRect()
    const dx = a.left - b.left
    const dy = a.top - b.top
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
    e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: CURVA_PANEL })
  }
  for (const e of raiz.querySelectorAll<HTMLElement>('[data-aparece]')) {
    e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-out' })
  }
}

/**
 * Un botón de la cabecera que aparece o se va abriéndose paso: crece desde
 * ancho cero (y sin el hueco que lo separa de su vecino) al mismo paso que la
 * barra, para que el resto de la cabecera se corra en lugar de saltar.
 * `lado` es dónde queda el hueco: tras el botón (`fin`) o antes (`inicio`).
 */
export function crecer(node: HTMLElement, { lado = 'fin' }: { lado?: 'inicio' | 'fin' } = {}): TransitionConfig {
  const ancho = node.offsetWidth
  const hueco = node.parentElement ? Number.parseFloat(getComputedStyle(node.parentElement).columnGap) || 0 : 0
  const margen = lado === 'fin' ? 'margin-inline-end' : 'margin-inline-start'
  return {
    duration: duracionPanel(PASO_PANEL),
    easing: circOut,
    css: (t) => `width:${t * ancho}px;min-width:0;${margen}:${(t - 1) * hueco}px;opacity:${t};overflow:hidden`,
  }
}
