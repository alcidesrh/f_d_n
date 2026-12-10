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

/** Un paso de una rampa como variable CSS (`var(--p-orange-100)`): se invierte sola en modo oscuro. */
export const tono = (rampa: string, paso: number) => `var(--p-${rampa}-${paso})`

/** El nombre de la rampa (`blue` → `Azul`); lo que no es de la paleta (un dato viejo), tal cual. */
export function etiquetaRampa(valor: string): string {
  return RAMPAS.find((r) => r.valor === valor)?.etiqueta ?? valor
}
