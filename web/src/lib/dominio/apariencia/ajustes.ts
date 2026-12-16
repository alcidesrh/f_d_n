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

/** Matiz (0 a 360) y cuánto color, como factor del de fábrica. */
interface Tinte {
  matiz: number
  croma: number
}

export type Acento = 'jade' | 'bosque' | 'violeta' | 'ciruela' | 'grafito'
export type Tono = 'pizarra' | 'neutro' | 'verde' | 'calido'
export type Contraste = 'normal' | 'alto'
export type Fondo = 'liso' | 'tenue' | 'gris'
export type Fuente = 'atkinson' | 'sistema'

/** El acento: botones, enlaces, lo elegido y el foco. Lejos de los colores que informan (canales, avisos). */
export const ACENTOS: Record<Acento, Tinte & { etiqueta: string }> = {
  jade: { etiqueta: 'Jade', matiz: 168, croma: 1 },
  bosque: { etiqueta: 'Bosque', matiz: 145, croma: 1 },
  violeta: { etiqueta: 'Violeta', matiz: 295, croma: 1.25 },
  ciruela: { etiqueta: 'Ciruela', matiz: 335, croma: 1.1 },
  grafito: { etiqueta: 'Grafito', matiz: 215, croma: 0.15 },
}

/** El tono de los grises: fondos, bordes y textos. */
export const TONOS: Record<Tono, Tinte & { etiqueta: string }> = {
  pizarra: { etiqueta: 'Pizarra', matiz: 215, croma: 1 },
  neutro: { etiqueta: 'Neutro', matiz: 215, croma: 0 },
  verde: { etiqueta: 'Verde', matiz: 165, croma: 1 },
  calido: { etiqueta: 'Cálido', matiz: 70, croma: 1.2 },
}

const FUENTES: Record<Fuente, string> = {
  atkinson: '"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif',
  sistema: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
}

/** Lo elegido: una opción de cada rasgo. */
export interface Ajustes {
  acento: Acento
  tono: Tono
  contraste: Contraste
  fondo: Fondo
  esquinas: number
  densidad: number
  sombras: number
  texto: number
  fuente: Fuente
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
  /** Los parámetros CSS de una opción. */
  css: (valor: V) => Record<`--ap-${string}`, string>
}

const opciones = <V extends string>(catalogo: Record<V, { etiqueta: string }>): Opcion<V>[] =>
  (Object.keys(catalogo) as V[]).map((valor) => ({ valor, etiqueta: catalogo[valor].etiqueta }))

export const AJUSTES: { [K in ClaveAjuste]: DefinicionAjuste<Ajustes[K]> } = {
  acento: {
    titulo: 'Color de acento',
    descripcion: 'Botones, enlaces, lo elegido y el foco.',
    opciones: opciones(ACENTOS),
    fabrica: 'jade',
    css: (v) => ({ '--ap-acento-matiz': String(ACENTOS[v].matiz), '--ap-acento-croma': String(ACENTOS[v].croma) }),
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
    titulo: 'Fondo de la página',
    descripcion: 'Lo que queda detrás de tarjetas, tablas y formularios.',
    opciones: [
      { valor: 'liso', etiqueta: 'Liso' },
      { valor: 'tenue', etiqueta: 'Tenue' },
      { valor: 'gris', etiqueta: 'Gris' },
    ],
    fabrica: 'tenue',
    css: (v) => ({ '--ap-fondo': v === 'liso' ? '0' : v === 'gris' ? '2' : '1' }),
  },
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
  { titulo: 'Forma', claves: ['esquinas', 'densidad', 'sombras'] },
  { titulo: 'Texto', claves: ['texto', 'fuente'] },
  { titulo: 'Movimiento', claves: ['movimiento'] },
]

export const CLAVES = Object.keys(AJUSTES) as ClaveAjuste[]

export function deFabrica(): Ajustes {
  return Object.fromEntries(CLAVES.map((c) => [c, AJUSTES[c].fabrica])) as unknown as Ajustes
}

export const esOpcion = <K extends ClaveAjuste>(clave: K, valor: unknown): valor is Ajustes[K] =>
  AJUSTES[clave].opciones.some((o) => o.valor === valor)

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
