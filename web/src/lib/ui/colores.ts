import { rgbaEnOklch } from './oklch.ts'

/**
 * El color de un token del diseño (`--jade`, `--ambar`…) en `oklch(L C H)`
 * literal, para quien no lee CSS (MapLibre, la barra del navegador). Los
 * tokens se calculan con `var()` y `calc()` a partir de la apariencia, así que
 * se resuelven pintándolos: primero en un elemento (el navegador evalúa
 * `var()` y `calc()`) y luego en un lienzo de un píxel, que da el color final.
 */
export function colorDeToken(variable: `--${string}`, otro: string): string {
  if (typeof document === 'undefined') return otro
  const sonda = document.createElement('span')
  sonda.style.color = `var(${variable})`
  sonda.style.display = 'none'
  document.body.append(sonda)
  try {
    return resolverColor(getComputedStyle(sonda).color) ?? otro
  } finally {
    sonda.remove()
  }
}

/** Un color CSS cualquiera, ya evaluado, en `oklch(L C H)`; `null` si no se pudo. */
export function resolverColor(color: string): string | null {
  try {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!ctx || !color) return null
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return rgbaEnOklch([r ?? 0, g ?? 0, b ?? 0, 1])
  } catch {
    return null
  }
}
