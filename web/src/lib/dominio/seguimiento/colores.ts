import { leerColor, rgbaEnOklch } from '#lib/ui/oklch.ts'

/**
 * Cada empresa en su color (`Empresa.color`, el nombre de una rampa; sin elegir,
 * el backend da el de su id). El mapa no lee variables CSS: aquí van los valores,
 * un paso fuerte sobre el mapa claro y uno claro sobre el oscuro.
 */
const RAMPAS: Record<string, [claro: string, oscuro: string]> = {
  blue: ['oklch(54.6% 0.245 262.881)', 'oklch(70.7% 0.165 254.624)'],
  sky: ['oklch(58.8% 0.158 241.966)', 'oklch(74.6% 0.16 232.661)'],
  cyan: ['oklch(60.9% 0.126 221.723)', 'oklch(78.9% 0.154 211.53)'],
  teal: ['oklch(60% 0.118 184.704)', 'oklch(77.7% 0.152 181.912)'],
  emerald: ['oklch(59.6% 0.145 163.225)', 'oklch(76.5% 0.177 163.223)'],
  green: ['oklch(62.7% 0.194 149.214)', 'oklch(79.2% 0.209 151.711)'],
  lime: ['oklch(64.8% 0.2 131.684)', 'oklch(84.1% 0.238 128.85)'],
  yellow: ['oklch(68.1% 0.162 75.834)', 'oklch(85.2% 0.199 91.936)'],
  amber: ['oklch(66.6% 0.179 58.318)', 'oklch(82.8% 0.189 84.429)'],
  orange: ['oklch(64.6% 0.222 41.116)', 'oklch(75% 0.183 55.934)'],
  red: ['oklch(57.7% 0.245 27.325)', 'oklch(70.4% 0.191 22.216)'],
  rose: ['oklch(58.6% 0.253 17.585)', 'oklch(71.2% 0.194 13.428)'],
  pink: ['oklch(59.2% 0.249 0.584)', 'oklch(71.8% 0.202 349.761)'],
  fuchsia: ['oklch(59.1% 0.293 322.896)', 'oklch(74% 0.238 322.16)'],
  purple: ['oklch(55.8% 0.288 302.321)', 'oklch(71.4% 0.203 305.504)'],
  violet: ['oklch(54.1% 0.281 293.009)', 'oklch(70.2% 0.183 293.541)'],
  indigo: ['oklch(51.1% 0.262 276.966)', 'oklch(67.3% 0.182 276.935)'],
  slate: ['oklch(44.6% 0.043 257.281)', 'oklch(70.4% 0.04 256.788)'],
  stone: ['oklch(44.4% 0.011 73.639)', 'oklch(70.9% 0.01 56.259)'],
}

export function colorEmpresa(rampa: string, oscuro: boolean): string {
  const par = RAMPAS[rampa] ?? RAMPAS.blue!
  return oscuro ? par[1] : par[0]
}

/** Los teléfonos de prueba: fuera de los colores de las empresas. */
export const colorTelefono = (oscuro: boolean): string => (oscuro ? 'oklch(0.932 0.006 197)' : 'oklch(0.276 0.019 225.4)')

/** Un color mezclado con negro (`cuanto` de 0 a 1), en oklch: la raya fina de lo recorrido resalta sobre el mapa claro. */
export function oscurecer(color: string, cuanto: number): string {
  const c = leerColor(color)
  if (!c) return color
  const m = (x: number) => Math.round(x * (1 - cuanto))
  return rgbaEnOklch([m(c[0]), m(c[1]), m(c[2]), c[3]])
}
