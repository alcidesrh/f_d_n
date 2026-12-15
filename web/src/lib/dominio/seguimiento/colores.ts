/**
 * Cada empresa en su color (`Empresa.color`, el nombre de una rampa; sin elegir,
 * el backend da el de su id). El mapa no lee variables CSS: aquí van los valores,
 * un paso fuerte sobre el mapa claro y uno claro sobre el oscuro.
 */
const RAMPAS: Record<string, [claro: string, oscuro: string]> = {
  blue: ['#2563eb', '#60a5fa'],
  sky: ['#0284c7', '#38bdf8'],
  cyan: ['#0891b2', '#22d3ee'],
  teal: ['#0d9488', '#2dd4bf'],
  emerald: ['#059669', '#34d399'],
  green: ['#16a34a', '#4ade80'],
  lime: ['#65a30d', '#a3e635'],
  yellow: ['#ca8a04', '#facc15'],
  amber: ['#d97706', '#fbbf24'],
  orange: ['#ea580c', '#fb923c'],
  red: ['#dc2626', '#f87171'],
  rose: ['#e11d48', '#fb7185'],
  pink: ['#db2777', '#f472b6'],
  fuchsia: ['#c026d3', '#e879f9'],
  purple: ['#9333ea', '#c084fc'],
  violet: ['#7c3aed', '#a78bfa'],
  indigo: ['#4f46e5', '#818cf8'],
  slate: ['#475569', '#94a3b8'],
  stone: ['#57534e', '#a8a29e'],
}

export function colorEmpresa(rampa: string, oscuro: boolean): string {
  const par = RAMPAS[rampa] ?? RAMPAS.blue!
  return oscuro ? par[1] : par[0]
}

/** Los teléfonos de prueba: fuera de los colores de las empresas. */
export const colorTelefono = (oscuro: boolean): string => (oscuro ? '#e4eaea' : '#1e2a2f')

/** `#rrggbb` mezclado con negro (`cuanto` de 0 a 1): la raya fina de lo recorrido resalta sobre el mapa claro. */
export const oscurecer = (hex: string, cuanto: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - cuanto))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
