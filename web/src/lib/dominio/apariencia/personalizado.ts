/**
 * Colores personalizados de la apariencia: la persona escribe un color en
 * oklch y de él se infiere su par en el otro modo (claro u oscuro). Puro, con
 * pruebas.
 *
 * En la cuenta se guarda como texto corto, `oklch-L-C-H` con L y C en
 * milésimas y H en grados enteros (`oklch-620-150-250`): cabe en lo que la
 * cuenta acepta (minúsculas, cifras y guiones, hasta 40) y no pide claves
 * nuevas.
 */

export interface Oklch {
  /** Claridad, de 0 a 1. */
  l: number
  /** Croma, de 0 a 0.4. */
  c: number
  /** Matiz, de 0 a 360. */
  h: number
}

const CODIGO = /^oklch-(\d{1,4})-(\d{1,3})-(\d{1,3})$/
const acotar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const redondear = (v: number, cifras: number) => Number(v.toFixed(cifras))

/** El color con los valores en su rango y redondeados como se guardan. */
function ajustar({ l, c, h }: Oklch): Oklch {
  return {
    l: redondear(acotar(l, 0, 1), 3),
    c: redondear(acotar(c, 0, 0.4), 3),
    h: Math.round(((h % 360) + 360) % 360),
  }
}

/**
 * Lee lo que la persona escribe: `oklch(62% 0.15 250)`, `oklch(0.62 0.15
 * 250deg)`, con o sin `/ alfa` (que se ignora), o solo los tres números.
 */
export function leerOklch(texto: string): Oklch | null {
  const limpio = texto.trim().toLowerCase().replace(/^oklch\s*\(\s*/, '').replace(/\s*\)\s*$/, '').split('/')[0]!.trim()
  const partes = limpio.split(/[\s,]+/).filter(Boolean)
  if (partes.length !== 3) return null
  const [ls, cs, hs] = partes as [string, string, string]
  const numero = (s: string) => (/^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN)
  let l = ls.endsWith('%') ? numero(ls.slice(0, -1)) / 100 : numero(ls)
  if (!ls.endsWith('%') && l > 1 && l <= 100) l /= 100
  const c = cs.endsWith('%') ? (numero(cs.slice(0, -1)) / 100) * 0.4 : numero(cs)
  const h = numero(hs.replace(/deg$/, ''))
  if (![l, c, h].every(Number.isFinite) || l < 0 || l > 1 || c < 0 || c > 0.5) return null
  return ajustar({ l, c, h })
}

export const codificar = (color: Oklch): string => {
  const { l, c, h } = ajustar(color)
  return `oklch-${Math.round(l * 1000)}-${Math.round(c * 1000)}-${h}`
}

export function decodificar(valor: unknown): Oklch | null {
  if (typeof valor !== 'string') return null
  const m = CODIGO.exec(valor)
  if (!m) return null
  const [l, c, h] = [Number(m[1]) / 1000, Number(m[2]) / 1000, Number(m[3])]
  if (l > 1 || c > 0.4 || h > 360) return null
  return { l, c, h }
}

export const esPersonalizado = (valor: unknown): valor is string => decodificar(valor) !== null

export const css = ({ l, c, h }: Oklch): string => `oklch(${redondear(l, 3)} ${redondear(c, 3)} ${h})`

/** Para mostrar y volver a editar: `oklch(62% 0.15 250)`. */
export const texto = ({ l, c, h }: Oklch): string => `oklch(${redondear(l * 100, 1)}% ${redondear(c, 3)} ${h})`

/**
 * El acento en los dos modos. Un color oscuro o medio (claridad menor que
 * 0.65) es el del modo claro, con texto blanco encima; uno claro es el del
 * oscuro. El otro se infiere con las proporciones del jade de la marca:
 * en claro ~0.5 de claridad, en oscuro ~0.74, con un 31% más de croma.
 */
export function acentoPersonalizado(color: Oklch) {
  const delClaro = color.l < 0.65
  const base = delClaro ? color.c : color.c / 1.31
  const con = (l: number, factor: number) => css({ l, c: Math.min(0.37, base * factor), h: color.h })
  return {
    claro: delClaro ? css(color) : con(0.52, 1),
    suave: con(0.936, 0.23),
    noche: delClaro ? con(0.74, 1.31) : css(color),
    nocheSuave: con(0.318, 0.47),
    sobreNoche: con(0.224, 0.37),
  }
}

/**
 * El fondo de una zona en los dos modos. Un color claro (0.55 o más) es el del
 * modo claro y su par oscuro queda cerca del papel oscuro (0.25) con poco
 * color; uno oscuro es el del modo oscuro y su par claro, casi blanco con un
 * toque del mismo matiz.
 */
export function fondoPersonalizado(color: Oklch) {
  const delClaro = color.l >= 0.55
  return {
    claro: delClaro ? css(color) : css({ l: 0.955, c: Math.min(0.03, color.c * 0.5), h: color.h }),
    oscuro: delClaro ? css({ l: 0.25, c: Math.min(0.035, color.c * 0.35), h: color.h }) : css(color),
  }
}
