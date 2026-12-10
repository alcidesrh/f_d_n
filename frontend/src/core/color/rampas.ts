/**
 * Colores que guarda una propiedad con el escalar GraphQL `Color` (`#[Color]`
 * en el backend: `Empresa.color`, el de las cajas de la administración): el
 * nombre de una rampa de la paleta (`styles/tema/paleta.css`), así sigue sola
 * al modo claro u oscuro. Espejo de `App\Attribute\Color::RAMPAS`, con su nombre.
 */
export const RAMPAS = [
  { valor: 'blue', etiqueta: 'Azul' },
  { valor: 'sky', etiqueta: 'Celeste' },
  { valor: 'cyan', etiqueta: 'Cian' },
  { valor: 'teal', etiqueta: 'Verde azulado' },
  { valor: 'emerald', etiqueta: 'Esmeralda' },
  { valor: 'green', etiqueta: 'Verde' },
  { valor: 'lime', etiqueta: 'Lima' },
  { valor: 'yellow', etiqueta: 'Amarillo' },
  { valor: 'amber', etiqueta: 'Ámbar' },
  { valor: 'orange', etiqueta: 'Naranja' },
  { valor: 'red', etiqueta: 'Rojo' },
  { valor: 'rose', etiqueta: 'Rosa' },
  { valor: 'pink', etiqueta: 'Rosado' },
  { valor: 'fuchsia', etiqueta: 'Fucsia' },
  { valor: 'purple', etiqueta: 'Morado' },
  { valor: 'violet', etiqueta: 'Violeta' },
  { valor: 'indigo', etiqueta: 'Índigo' },
  { valor: 'slate', etiqueta: 'Gris azulado' },
  { valor: 'stone', etiqueta: 'Gris piedra' },
] as const

export type Rampa = (typeof RAMPAS)[number]['valor']

/** Pasos de cada rampa (`--p-blue-50` … `--p-blue-950`). */
export const PASOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const

/**
 * Intensidad de las muestras del selector de colores: el paso de la rampa con
 * que se pintan. Más alto, más intenso (en modo oscuro las rampas se invierten
 * y el mismo paso sale más claro, que sobre fondo oscuro también resalta). El
 * 600 es el del seguimiento: la muestra se ve como la empresa en el mapa. Un
 * `ColorPicker` puede usar otro con el attr `paso`.
 */
export const PASO_MUESTRA = 600

/** `paso` si es uno de la rampa; si no, `PASO_MUESTRA` (un paso que no existe no pinta nada). */
export function pasoMuestra(paso: unknown): number {
  const n = Number(paso)
  return (PASOS as readonly number[]).includes(n) ? n : PASO_MUESTRA
}

/** Un paso de una rampa como variable CSS (`var(--p-orange-100)`): se invierte sola en modo oscuro. */
export const tono = (rampa: string, paso: number) => `var(--p-${rampa}-${paso})`

/** El nombre de la rampa (`blue` → `Azul`); lo que no es de la paleta (un dato viejo), tal cual. */
export function etiquetaRampa(valor: string): string {
  return RAMPAS.find((r) => r.valor === valor)?.etiqueta ?? valor
}
