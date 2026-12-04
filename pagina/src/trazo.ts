/**
 * El trazo de una ruta que se dibuja poco a poco (puro, en píxeles de la pantalla):
 * cuánto mide, en qué fracción de su largo queda cada vértice y la línea hasta una
 * fracción. Lo anima `CicloRutas`.
 */

export type Px = readonly [number, number]

/** El largo de la línea y, por vértice, la fracción del largo hasta él (0 el primero, 1 el último). */
export function medir(puntos: readonly Px[]): { largo: number; en: number[] } {
  let largo = 0
  const hasta = puntos.map((p, i) => (i === 0 ? 0 : (largo += Math.hypot(p[0] - puntos[i - 1]![0], p[1] - puntos[i - 1]![1]))))
  return { largo, en: hasta.map((d, i) => (largo > 0 ? d / largo : i === 0 ? 0 : 1)) }
}

/** La línea (el `d` de un `<path>`) desde el primer vértice hasta la fracción `f` del largo. */
export function trazoHasta(puntos: readonly Px[], en: readonly number[], f: number): string {
  if (puntos.length < 2 || f <= 0) return ''
  const xy = ([x, y]: Px) => `${x.toFixed(1)} ${y.toFixed(1)}`
  let d = `M${xy(puntos[0]!)}`
  for (let i = 1; i < puntos.length; i++) {
    const [a, b] = [puntos[i - 1]!, puntos[i]!]
    if (en[i]! <= f) {
      d += `L${xy(b)}`
      continue
    }
    const t = (f - en[i - 1]!) / (en[i]! - en[i - 1]!)
    d += `L${xy([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])}`
    break
  }
  return d
}

/** Segundos para dibujar una línea de `largo`: de 0.3 a 1.5, según lo que mide junto a la más larga (`mayor`). */
export const duracionDibujo = (largo: number, mayor: number): number => 0.3 + 1.2 * (mayor > 0 ? Math.min(1, largo / mayor) : 0)
