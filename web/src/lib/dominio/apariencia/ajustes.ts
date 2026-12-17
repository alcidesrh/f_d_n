/**
 * Catálogo de la apariencia (Mi cuenta → Apariencia): cada rasgo general del
 * diseño que la persona puede cambiar, sus opciones, el de fábrica y las
 * variables CSS con que se aplica. Puro, con pruebas.
 *
 * La arquitectura, en tres capas:
 *  1. Parámetros `--ap-*`: los escribe la app en el `style` de <html>, solo
 *     los que no son de fábrica (el de fábrica está en `app.css`; una prueba
 *     compara los dos lados).
 *  2. Tokens del diseño (`app.css`): los colores (`--anden`, `--tinta`,
 *     `--jade`…), los radios, las sombras, el espaciado, la letra y las
 *     duraciones se calculan con esos parámetros, en claro y en oscuro.
 *  3. Componentes: solo usan los tokens (clases de Tailwind), así que siguen
 *     cualquier cambio sin saber de él.
 *
 * Un rasgo nuevo: su entrada aquí (y en `GRUPOS`), su parámetro de fábrica
 * en `app.css` y los tokens que lo lean.
 */

import { PALETA, type Familia } from './paleta.ts'
import { acentoPersonalizado, decodificar, esPersonalizado, fondoPersonalizado } from './personalizado.ts'

/** Un color que la persona escribió en oklch, como se guarda (`oklch-620-150-250`). */
export type Personalizado = `oklch-${number}-${number}-${number}`

/** Matiz (0 a 360) y cuánto color, como factor del de fábrica. */
interface Tinte {
  matiz: number
  croma: number
}

/** Un color en claro y en oscuro: lo que escribe un rasgo que elige un color. */
interface Par {
  claro: string
  oscuro: string
}

/**
 * El acento: botones, enlaces, lo elegido y el foco. El jade es el de la
 * marca; los demás, de la paleta de Tailwind: el 700 en claro (con texto
 * blanco encima), el 100 para lo elegido, y en oscuro el 400 y el 900.
 */
interface ColorAcento {
  etiqueta: string
  claro: string
  suave: string
  noche: string
  nocheSuave: string
  sobreNoche: string
}
const deTailwind = (etiqueta: string, f: Familia): ColorAcento => ({
  etiqueta,
  claro: PALETA[f][700],
  suave: PALETA[f][100],
  noche: PALETA[f][400],
  nocheSuave: PALETA[f][900],
  sobreNoche: PALETA[f][950],
})
export const ACENTOS = {
  jade: {
    etiqueta: 'Jade',
    claro: 'oklch(0.498 0.097 168)',
    suave: 'oklch(0.936 0.0227 168)',
    noche: 'oklch(0.74 0.127 168)',
    nocheSuave: 'oklch(0.318 0.046 168)',
    sobreNoche: 'oklch(0.224 0.036 168)',
  },
  esmeralda: deTailwind('Esmeralda', 'emerald'),
  verde: deTailwind('Verde', 'green'),
  lima: deTailwind('Lima', 'lime'),
  turquesa: deTailwind('Turquesa', 'teal'),
  cian: deTailwind('Cian', 'cyan'),
  celeste: deTailwind('Celeste', 'sky'),
  azul: deTailwind('Azul', 'blue'),
  indigo: deTailwind('Índigo', 'indigo'),
  violeta: deTailwind('Violeta', 'violet'),
  purpura: deTailwind('Púrpura', 'purple'),
  fucsia: deTailwind('Fucsia', 'fuchsia'),
  rosa: deTailwind('Rosa', 'pink'),
  frambuesa: deTailwind('Frambuesa', 'rose'),
  naranja: deTailwind('Naranja', 'orange'),
  ambar: deTailwind('Ámbar', 'amber'),
  grafito: deTailwind('Grafito', 'slate'),
  zinc: deTailwind('Zinc', 'zinc'),
  piedra: deTailwind('Piedra', 'stone'),
} satisfies Record<string, ColorAcento>
export type Acento = keyof typeof ACENTOS

/** Los cinco colores del acento elegido, del catálogo o personalizado. */
function colorAcento(v: Acento | Personalizado): ColorAcento {
  if (v in ACENTOS) return ACENTOS[v as Acento]
  const color = decodificar(v)
  return color ? { etiqueta: 'Personalizado', ...acentoPersonalizado(color) } : ACENTOS.jade
}

/**
 * El tono de los grises: fondos, bordes y textos. Pizarra es el de fábrica;
 * los demás siguen a los grises de Tailwind (matiz y color de su 800).
 */
export const TONOS = {
  pizarra: { etiqueta: 'Pizarra', matiz: 215, croma: 1 },
  neutro: { etiqueta: 'Neutro', matiz: 215, croma: 0 },
  slate: { etiqueta: 'Azulado', matiz: 260, croma: 2.16 },
  gris: { etiqueta: 'Gris', matiz: 257, croma: 1.74 },
  zinc: { etiqueta: 'Zinc', matiz: 286, croma: 0.32 },
  niebla: { etiqueta: 'Niebla', matiz: 217, croma: 0.58 },
  verde: { etiqueta: 'Verde', matiz: 165, croma: 1 },
  oliva: { etiqueta: 'Oliva', matiz: 107, croma: 0.84 },
  piedra: { etiqueta: 'Piedra', matiz: 34, croma: 0.37 },
  topo: { etiqueta: 'Topo', matiz: 36.5, croma: 0.58 },
  calido: { etiqueta: 'Cálido', matiz: 70, croma: 1.2 },
  malva: { etiqueta: 'Malva', matiz: 320, croma: 1.26 },
} satisfies Record<string, Tinte & { etiqueta: string }>
export type Tono = keyof typeof TONOS

/**
 * El fondo de una zona (área central, barras laterales, cabecera). Los dos
 * primeros siguen a los grises de la app; los tintes son el 100 de Tailwind
 * en claro (el 50 apenas se distingue del blanco de las tarjetas) y su 950 mezclado con el papel en oscuro.
 */
const tinte = (etiqueta: string, f: Familia): Par & { etiqueta: string } => ({
  etiqueta,
  claro: PALETA[f][100],
  oscuro: `color-mix(in oklch, ${PALETA[f][950]} 35%, var(--papel))`,
})
export const FONDOS = {
  gris: { etiqueta: 'Gris de fondo', claro: 'var(--anden)', oscuro: 'var(--anden)' },
  blanco: { etiqueta: 'Blanco', claro: 'var(--papel)', oscuro: 'var(--papel)' },
  marcado: {
    etiqueta: 'Gris marcado',
    claro: 'oklch(0.925 calc(0.006 * var(--ap-tinte)) var(--ap-matiz))',
    oscuro: 'oklch(0.18 calc(0.01 * var(--ap-tinte)) var(--ap-matiz))',
  },
  azul: tinte('Azul', 'blue'),
  celeste: tinte('Celeste', 'sky'),
  turquesa: tinte('Turquesa', 'teal'),
  esmeralda: tinte('Esmeralda', 'emerald'),
  lima: tinte('Lima', 'lime'),
  ambar: tinte('Ámbar', 'amber'),
  naranja: tinte('Naranja', 'orange'),
  rosa: tinte('Rosa', 'pink'),
  violeta: tinte('Violeta', 'violet'),
  piedra: tinte('Piedra', 'stone'),
} satisfies Record<string, Par & { etiqueta: string }>
export type ColorFondo = keyof typeof FONDOS

/** El fondo de zona elegido, del catálogo o personalizado. */
function colorFondo(v: ColorFondo | Personalizado): Par {
  if (v in FONDOS) return FONDOS[v as ColorFondo]
  const color = decodificar(v)
  return color ? fondoPersonalizado(color) : FONDOS.gris
}

export type Contraste = 'normal' | 'alto'
export type Fondo = 'liso' | 'tenue' | 'gris'
export type Fuente = 'atkinson' | 'sistema'
export type Optico = 'auto' | '20' | '24' | '40' | '48'

const FUENTES: Record<Fuente, string> = {
  atkinson: '"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif',
  sistema: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
}

/** Lo elegido: una opción de cada rasgo. */
export interface Ajustes {
  acento: Acento | Personalizado
  tono: Tono
  contraste: Contraste
  fondo: Fondo
  centro: ColorFondo | Personalizado
  barras: ColorFondo | Personalizado
  cabecera: ColorFondo | Personalizado
  esquinas: number
  densidad: number
  sombras: number
  texto: number
  fuente: Fuente
  iconoTam: number
  iconoPeso: number
  iconoGrado: number
  iconoOptico: Optico
  movimiento: number
}
export type ClaveAjuste = keyof Ajustes

export interface Opcion<V> {
  valor: V
  etiqueta: string
}

export interface DefinicionAjuste<V> {
  titulo: string
  /** Qué cambia, en el editor. */
  descripcion: string
  opciones: readonly Opcion<V>[]
  fabrica: V
  /** Si acepta además un valor libre (un color personalizado). */
  libre?: (valor: unknown) => boolean
  /** Los parámetros CSS de una opción. */
  css: (valor: V) => Record<`--ap-${string}`, string>
}

const opciones = <V extends string>(catalogo: Record<V, { etiqueta: string }>): Opcion<V>[] =>
  (Object.keys(catalogo) as V[]).map((valor) => ({ valor, etiqueta: catalogo[valor].etiqueta }))

/** Un rasgo de fondo de zona: `--ap-<zona>-claro` y `--ap-<zona>-oscuro`. */
function zona(nombre: string, titulo: string, descripcion: string, fabrica: ColorFondo): DefinicionAjuste<ColorFondo | Personalizado> {
  return {
    titulo,
    descripcion,
    opciones: opciones(FONDOS),
    fabrica,
    libre: esPersonalizado,
    css: (v) => {
      const par = colorFondo(v)
      return { [`--ap-${nombre}-claro`]: par.claro, [`--ap-${nombre}-oscuro`]: par.oscuro }
    },
  }
}

export const AJUSTES: { [K in ClaveAjuste]: DefinicionAjuste<Ajustes[K]> } = {
  acento: {
    titulo: 'Color de acento',
    descripcion: 'Botones, enlaces, lo elegido y el foco.',
    opciones: opciones(ACENTOS),
    fabrica: 'jade',
    libre: esPersonalizado,
    css: (v) => {
      const a = colorAcento(v)
      return {
        '--ap-acento': a.claro,
        '--ap-acento-suave': a.suave,
        '--ap-acento-noche': a.noche,
        '--ap-acento-noche-suave': a.nocheSuave,
        '--ap-sobre-acento-noche': a.sobreNoche,
      }
    },
  },
  tono: {
    titulo: 'Tono',
    descripcion: 'El matiz de fondos, bordes y textos.',
    opciones: opciones(TONOS),
    fabrica: 'pizarra',
    css: (v) => ({ '--ap-matiz': String(TONOS[v].matiz), '--ap-tinte': String(TONOS[v].croma) }),
  },
  contraste: {
    titulo: 'Contraste',
    descripcion: 'Alto: textos secundarios más oscuros (más claros en el modo oscuro) y bordes más marcados.',
    opciones: [
      { valor: 'normal', etiqueta: 'Normal' },
      { valor: 'alto', etiqueta: 'Alto' },
    ],
    fabrica: 'normal',
    css: (v) => ({ '--ap-contraste': v === 'alto' ? '1' : '0' }),
  },
  fondo: {
    titulo: 'Gris de fondo',
    descripcion: 'El gris claro de la aplicación, que llevan las zonas con «Gris de fondo».',
    opciones: [
      { valor: 'liso', etiqueta: 'Liso' },
      { valor: 'tenue', etiqueta: 'Tenue' },
      { valor: 'gris', etiqueta: 'Gris' },
    ],
    fabrica: 'tenue',
    css: (v) => ({ '--ap-fondo': v === 'liso' ? '0' : v === 'gris' ? '2' : '1' }),
  },
  centro: zona('centro', 'Fondo del área central', 'Detrás de tarjetas, tablas y formularios: el tablero y las demás pantallas.', 'gris'),
  barras: zona('barras', 'Fondo de las barras laterales', 'El menú y la administración, también el menú del teléfono.', 'blanco'),
  cabecera: zona('cabecera', 'Fondo de la cabecera', 'La franja de arriba, con el título, la búsqueda y los accesos.', 'gris'),
  esquinas: {
    titulo: 'Esquinas',
    descripcion: 'Qué tan redondeados son botones, campos, tarjetas y diálogos.',
    opciones: [
      { valor: 0, etiqueta: 'Rectas' },
      { valor: 0.5, etiqueta: 'Suaves' },
      { valor: 1, etiqueta: 'Normales' },
      { valor: 1.5, etiqueta: 'Redondas' },
      { valor: 2, etiqueta: 'Muy redondas' },
    ],
    fabrica: 1,
    css: (v) => ({ '--ap-esquinas': String(v) }),
  },
  densidad: {
    titulo: 'Densidad',
    descripcion: 'El espacio dentro y entre botones, campos, listas, tablas y menús.',
    opciones: [
      { valor: 0.875, etiqueta: 'Compacta' },
      { valor: 1, etiqueta: 'Normal' },
      { valor: 1.125, etiqueta: 'Amplia' },
    ],
    fabrica: 1,
    css: (v) => ({ '--ap-densidad': String(v) }),
  },
  sombras: {
    titulo: 'Sombras',
    descripcion: 'Bajo menús, diálogos, avisos y lo que se arrastra.',
    opciones: [
      { valor: 0, etiqueta: 'Ninguna' },
      { valor: 1, etiqueta: 'Suaves' },
      { valor: 1.75, etiqueta: 'Marcadas' },
    ],
    fabrica: 1,
    css: (v) => ({ '--ap-sombras': String(v) }),
  },
  texto: {
    titulo: 'Tamaño del texto',
    descripcion: 'Textos y controles crecen juntos.',
    opciones: [
      { valor: 14, etiqueta: 'Pequeño' },
      { valor: 15, etiqueta: 'Normal' },
      { valor: 16, etiqueta: 'Grande' },
      { valor: 17, etiqueta: 'Más grande' },
      { valor: 18, etiqueta: 'Muy grande' },
    ],
    fabrica: 15,
    css: (v) => ({ '--ap-texto': `${v}px` }),
  },
  fuente: {
    titulo: 'Letra',
    descripcion: 'La de toda la aplicación. Los letreros de cifras conservan la suya.',
    opciones: [
      { valor: 'atkinson', etiqueta: 'Atkinson' },
      { valor: 'sistema', etiqueta: 'La del equipo' },
    ],
    fabrica: 'atkinson',
    css: (v) => ({ '--ap-fuente': FUENTES[v] }),
  },
  iconoTam: {
    titulo: 'Tamaño',
    descripcion: 'El de todos los íconos, sin cambiar el del texto.',
    opciones: [
      { valor: 0.875, etiqueta: 'Pequeños' },
      { valor: 1, etiqueta: 'Normales' },
      { valor: 1.125, etiqueta: 'Grandes' },
      { valor: 1.25, etiqueta: 'Muy grandes' },
    ],
    fabrica: 1,
    css: (v) => ({ '--ap-icono-escala': String(v) }),
  },
  iconoPeso: {
    titulo: 'Grosor',
    descripcion: 'El grosor del trazo (peso).',
    opciones: [
      { valor: 200, etiqueta: 'Fino' },
      { valor: 300, etiqueta: 'Ligero' },
      { valor: 400, etiqueta: 'Normal' },
      { valor: 500, etiqueta: 'Medio' },
      { valor: 600, etiqueta: 'Grueso' },
    ],
    fabrica: 400,
    css: (v) => ({ '--ap-icono-peso': String(v) }),
  },
  iconoGrado: {
    titulo: 'Grado',
    descripcion: 'Afina o engruesa el trazo sin cambiar el tamaño. El bajo suaviza los íconos claros sobre fondo oscuro.',
    opciones: [
      { valor: -25, etiqueta: 'Bajo' },
      { valor: 0, etiqueta: 'Normal' },
      { valor: 200, etiqueta: 'Alto' },
    ],
    fabrica: 0,
    css: (v) => ({ '--ap-icono-grado': String(v) }),
  },
  iconoOptico: {
    titulo: 'Tamaño óptico',
    descripcion: 'El dibujo pensado para un tamaño: los pequeños, más abiertos y gruesos; los grandes, más finos. Automático usa el de cada ícono.',
    opciones: [
      { valor: 'auto', etiqueta: 'Automático' },
      { valor: '20', etiqueta: '20' },
      { valor: '24', etiqueta: '24' },
      { valor: '40', etiqueta: '40' },
      { valor: '48', etiqueta: '48' },
    ],
    fabrica: 'auto',
    // `initial` deja la variable sin valor: el ícono usa su propio tamaño.
    css: (v) => ({ '--ap-icono-optico': v === 'auto' ? 'initial' : v }),
  },
  movimiento: {
    titulo: 'Animaciones',
    descripcion: 'Paneles, menús y transiciones. Sin ellas todo cambia al instante.',
    opciones: [
      { valor: 1, etiqueta: 'Normales' },
      { valor: 0.5, etiqueta: 'Rápidas' },
      { valor: 0, etiqueta: 'Ninguna' },
    ],
    fabrica: 1,
    css: (v) => ({ '--ap-movimiento': String(v) }),
  },
}

/** Secciones del editor, en orden. */
export const GRUPOS: readonly { titulo: string; claves: readonly ClaveAjuste[] }[] = [
  { titulo: 'Color', claves: ['acento', 'tono', 'contraste', 'fondo'] },
  { titulo: 'Fondos', claves: ['centro', 'barras', 'cabecera'] },
  { titulo: 'Forma', claves: ['esquinas', 'densidad', 'sombras'] },
  { titulo: 'Texto', claves: ['texto', 'fuente'] },
  { titulo: 'Íconos', claves: ['iconoTam', 'iconoPeso', 'iconoGrado', 'iconoOptico'] },
  { titulo: 'Movimiento', claves: ['movimiento'] },
]

export const CLAVES = Object.keys(AJUSTES) as ClaveAjuste[]

export function deFabrica(): Ajustes {
  return Object.fromEntries(CLAVES.map((c) => [c, AJUSTES[c].fabrica])) as unknown as Ajustes
}

/** Si el valor vale para el rasgo: una de sus opciones o, donde se acepta, un color personalizado. */
export const esOpcion = <K extends ClaveAjuste>(clave: K, valor: unknown): valor is Ajustes[K] => {
  const d = AJUSTES[clave] as DefinicionAjuste<unknown>
  return d.opciones.some((o) => o.valor === valor) || (d.libre?.(valor) ?? false)
}

/** Los rasgos que aceptan un color personalizado. */
export const aceptaPersonalizado = (clave: ClaveAjuste): boolean => !!(AJUSTES[clave] as DefinicionAjuste<unknown>).libre

/** Lo guardado como `Ajustes`: de cada clave, lo que sea una opción vigente; lo demás, de `base`. */
export function normalizar(entrada: unknown, base: Ajustes = deFabrica()): Ajustes {
  const datos = entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? (entrada as Record<string, unknown>) : {}
  const out = { ...base } as Record<ClaveAjuste, unknown>
  for (const clave of CLAVES) if (esOpcion(clave, datos[clave])) out[clave] = datos[clave]
  return out as unknown as Ajustes
}

export const iguales = (a: Ajustes, b: Ajustes): boolean => CLAVES.every((c) => a[c] === b[c])
export const esDeFabrica = (a: Ajustes): boolean => iguales(a, deFabrica())

/** Los parámetros CSS de lo elegido que no son de fábrica (los de fábrica, de `app.css`). */
export function variablesCss(ajustes: Ajustes): Record<string, string> {
  const out: Record<string, string> = {}
  for (const clave of CLAVES) {
    const d = AJUSTES[clave] as DefinicionAjuste<unknown>
    if (ajustes[clave] !== d.fabrica) Object.assign(out, d.css(ajustes[clave]))
  }
  return out
}

/** Todos los parámetros de fábrica (para comparar con `app.css`). */
export function variablesDeFabrica(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const clave of CLAVES) {
    const d = AJUSTES[clave] as DefinicionAjuste<unknown>
    Object.assign(out, d.css(d.fabrica))
  }
  return out
}

/** Todos los nombres de parámetro (para quitar los que vuelven a ser de fábrica). */
export const NOMBRES_CSS: readonly string[] = Object.keys(
  Object.assign({}, ...CLAVES.flatMap((c) => (AJUSTES[c].opciones as readonly Opcion<unknown>[]).map((o) => (AJUSTES[c] as DefinicionAjuste<unknown>).css(o.valor)))),
)

/**
 * En la cuenta (objeto libre que comparte con el frontend anterior), cada
 * rasgo va con el prefijo `web` (`webAcento`…), así ninguno pisa lo del otro.
 */
const enLaCuentaComo = (clave: ClaveAjuste) => `web${clave[0]!.toUpperCase()}${clave.slice(1)}`

/** Lo que la cuenta trae para este frontend; `null` si nada (queda lo de este equipo). */
export function ajustesDeLaCuenta(remota: unknown): Ajustes | null {
  if (!remota || typeof remota !== 'object' || Array.isArray(remota)) return null
  const datos = remota as Record<string, unknown>
  if (!CLAVES.some((c) => enLaCuentaComo(c) in datos)) return null
  return normalizar(Object.fromEntries(CLAVES.map((c) => [c, datos[enLaCuentaComo(c)]])))
}

/** Lo que se manda a la cuenta: lo que ya tenía, con los rasgos de este frontend. */
export function conAjustes(remota: Record<string, unknown>, ajustes: Ajustes): Record<string, unknown> {
  return { ...remota, ...Object.fromEntries(CLAVES.map((c) => [enLaCuentaComo(c), ajustes[c]])) }
}
