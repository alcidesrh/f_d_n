/**
 * Colores en oklch: el formato de todos los colores del frontend. Lee hex,
 * `rgb()`/`rgba()` y `oklch()`; escribe siempre `oklch(L C H)` (con `/ alfa`
 * si no es opaco), con L de 0 a 1, como los tokens de `app.css`. Lo usan quienes
 * no leen CSS (el mapa) y los colores de terceros (Protomaps) para pasarlos a
 * oklch, y el filtro oscuro del mapa, que se calcula en sRGB.
 */

/** sRGB de 0 a 255 y alfa de 0 a 1. */
export type Rgba = [number, number, number, number]

const lineal = (c: number) => {
  const x = c / 255
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}
const gamma = (x: number) => {
  const c = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, c)) * 255)
}

/** sRGB → oklch [L 0–1, C, H en grados]. */
export function rgbAOklch([r, g, b]: Rgba): [number, number, number] {
  const [R, G, B] = [lineal(r), lineal(g), lineal(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const C = Math.hypot(a, bb)
  const H = C < 1e-4 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360
  return [L, C, H]
}

/** oklch → sRGB (fuera de gama se recorta). */
export function oklchARgb(L: number, C: number, H: number, alfa = 1): Rgba {
  const h = (H * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    alfa,
  ]
}

const num = (x: number, d: number) => String(Number(x.toFixed(d)))

/** `oklch(L C H)` con L de 0 a 1; `/ alfa` solo si no es opaco. */
export function formatoOklch(L: number, C: number, H: number, alfa = 1): string {
  const cr = C < 0.0005
  const base = `oklch(${num(L, 3)} ${cr ? 0 : num(C, 3)} ${cr ? 0 : num(H, 1)}`
  return alfa < 1 ? `${base} / ${num(alfa, 3)})` : `${base})`
}

/** Un color en sRGB: hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), `rgb()`, `rgba()` u `oklch()`; `null` si no es un color. */
export function leerColor(texto: string): Rgba | null {
  const t = texto.trim().toLowerCase()
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t)
  if (m) {
    let h = m[1]!
    if (h.length === 3) h = [...h].map((c) => c + c).join('')
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+)\s*)?\)$/.exec(t)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
  m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(t)
  if (m) return oklchARgb(Number(m[1]) / (m[2] ? 100 : 1), Number(m[3]), Number(m[4]), m[5] === undefined ? 1 : Number(m[5]))
  return null
}

/** Cualquier color que `leerColor` entienda, en oklch; lo demás, igual. */
export function enOklch(texto: string): string {
  if (/^oklch\(/i.test(texto.trim())) return texto
  const c = leerColor(texto)
  return c ? formatoOklch(...rgbAOklch(c), c[3]) : texto
}

/** Un color sRGB en oklch. */
export const rgbaEnOklch = (c: Rgba): string => formatoOklch(...rgbAOklch(c), c[3])
