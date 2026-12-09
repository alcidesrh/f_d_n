/**
 * Color de una empresa (`Empresa.color`): el nombre de una rampa de la paleta
 * (`styles/tema/paleta.css`), así sigue sola al modo claro u oscuro. El
 * backend lo da siempre (sin elegir, el de su id); estos son los que se pueden
 * elegir, espejo de `App\Administracion\Datos::COLORES`, con su nombre.
 */
export const COLORES_EMPRESA = [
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

/** Un paso de la rampa de la empresa como variable CSS (`var(--p-orange-100)`): se invierte sola en modo oscuro. */
export const tonoEmpresa = (color: string, paso: number) => `var(--p-${color}-${paso})`
