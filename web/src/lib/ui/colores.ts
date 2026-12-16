/**
 * El color de un token del diseño (`--jade`, `--ambar`…) en `#rrggbb`, para
 * quien no lee CSS (MapLibre, un lienzo, la barra del navegador). Los tokens
 * se calculan en oklch con los parámetros de la apariencia, así que se
 * resuelven pintándolos: primero en un elemento (el navegador evalúa `var()`
 * y `calc()`) y luego en un lienzo de un píxel (pasa a sRGB).
 */
export function colorDeToken(variable: `--${string}`, otro: string): string {
  if (typeof document === 'undefined') return otro
  const sonda = document.createElement('span')
  sonda.style.color = `var(${variable})`
  sonda.style.display = 'none'
  document.body.append(sonda)
  try {
    return enHex(getComputedStyle(sonda).color) ?? otro
  } finally {
    sonda.remove()
  }
}

/** Un color CSS cualquiera (oklch incluido) en `#rrggbb`; `null` si no se pudo. */
export function enHex(color: string): string | null {
  try {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!ctx || !color) return null
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return `#${[r, g, b].map((x) => (x ?? 0).toString(16).padStart(2, '0')).join('')}`
  } catch {
    return null
  }
}
