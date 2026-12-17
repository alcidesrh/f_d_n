/**
 * El listado genérico de una entidad (`/lista/:entity`), sin DOM: qué columnas
 * se muestran, cómo se lee cada celda, qué argumento de la colección filtra
 * cada columna y cómo se ordena. Las reglas son las del listado actual.
 */
import type { CollectionFieldConfig, ListOptions } from './configuracion.ts'
import { PRESETS_ANCHO } from './editorConfiguracion.ts'
import type { EntitySchema, OrderCondition } from './tipos.ts'

/** Argumento de la colección que combina los filtros con OR (`ColumnaFilter::COMBINAR`). */
export const COMBINAR = '_combinar'

/** Tamaño de página por defecto y los que se ofrecen. */
export const TAM_PAGINA = 25
export const TAMANOS_PAGINA = [10, 25, 50, 100]

/** Entidades que se ven pero no se editan desde el listado. */
export const SOLO_LECTURA: ReadonlySet<string> = new Set(['BoletoAsiento'])

/** Entidades con muchos registros: sus selectores buscan en el servidor al teclear. */
export const BUSQUEDA_REMOTA: ReadonlySet<string> = new Set(['Usuario', 'Trayecto', 'Ruta', 'Enclave'])
export const esBusquedaRemota = (entidad: string | null | undefined) => !!entidad && BUSQUEDA_REMOTA.has(entidad)

export type TipoCampo = 'fecha' | 'hora' | 'relacion' | 'numero' | 'booleano' | 'texto'

export interface Columna {
  campo: string
  titulo: string
  tipo: TipoCampo
  ordenable: boolean
  filtrable: boolean
  /** Relación a muchos: el filtro acepta varios valores. */
  muchos: boolean
  /** Entidad de la relación, si lo es. */
  destino: string | null
  ancho: string | null
  /** Se edita en línea: lo habilita la configuración y la mutación de actualizar acepta el campo. */
  editable: boolean
  /** Su filtro de relación busca en el servidor al teclear (`autocomplete` en la configuración). */
  autocompletar: boolean
}

/** Subselección propia de algunas relaciones, y cómo se leen. */
const PRESENTADORES: Record<string, Record<string, { seleccion: string; texto: (v: Record<string, unknown>) => string }>> = {
  BoletoTarifa: {
    trayecto: {
      seleccion: 'id\norigen {\n  label\n}\ndestino {\n  label\n}',
      texto: (t) =>
        [t.origen, t.destino]
          .map((p) => (p as { label?: unknown } | null)?.label)
          .filter((l) => l != null && l !== '')
          .join(' → '),
    },
  },
}

export function seleccionesDe(entidad: string, campos: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of campos) {
    const p = PRESENTADORES[entidad]?.[c]
    if (p) out[c] = p.seleccion
  }
  return out
}

export function tipoDeCampo(entidad: EntitySchema, campo: string): TipoCampo {
  const f = entidad.fields.find((x) => x.name === campo)
  if (!f) return 'texto'
  if (f.isRelation) return 'relacion'
  if (f.namedType === 'Date' || f.namedType === 'DateTime') return 'fecha'
  if (f.namedType === 'Time') return 'hora'
  if (f.namedType === 'Int' || f.namedType === 'Float') return 'numero'
  if (f.namedType === 'Boolean') return 'booleano'
  return 'texto'
}

const aMuchos = (entidad: EntitySchema, campo: string) => {
  const f = entidad.fields.find((x) => x.name === campo)
  return Boolean(f?.isRelation && f.isList)
}

export interface ArgsDeFiltro {
  unico: string | null
  lista: string | null
  desde: string | null
  hasta: string | null
}

/**
 * Argumentos de la colección que filtran una columna: el del mismo nombre,
 * `{campo}_list` para relaciones a muchos, `{campo}_after/_before` para
 * fechas y `{campo}_contains` para textos. Sin ninguno, no se filtra.
 */
export function argsDeFiltro(entidad: EntitySchema, campo: string): ArgsDeFiltro {
  const hay = (n: string) => entidad.filterArgs.some((a) => a.name === n)
  const nada = { unico: null, lista: null, desde: null, hasta: null }
  if (aMuchos(entidad, campo) && hay(`${campo}_list`)) return { ...nada, lista: `${campo}_list` }
  if (hay(campo)) return { ...nada, unico: campo }
  if (tipoDeCampo(entidad, campo) === 'fecha') {
    const desde = hay(`${campo}_after`) ? `${campo}_after` : null
    const hasta = hay(`${campo}_before`) ? `${campo}_before` : null
    if (desde || hasta) return { ...nada, desde, hasta }
  }
  if (hay(`${campo}_contains`)) return { ...nada, unico: `${campo}_contains` }
  return nada
}

export function filtraEnServidor(entidad: EntitySchema, campo: string): boolean {
  const a = argsDeFiltro(entidad, campo)
  return Boolean(a.unico || a.lista || a.desde || a.hasta)
}

/** `fechaSalida` → `Fecha salida`; el label configurado si no es el nombre del campo. */
export function tituloDeColumna(c: { field: string; label?: string | null }): string {
  const label = c.label?.trim()
  if (label && label !== c.field) return label
  const w = c.field
    .replace(/^_+/, '')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
  return w.charAt(0).toUpperCase() + w.slice(1)
}

/**
 * Columnas visibles: las configuradas, en su orden; sin configuración, los
 * campos hoja de la entidad menos `id`. Una columna que la entidad ya no tiene
 * no se muestra.
 */
export function columnasDe(entidad: EntitySchema, config: CollectionFieldConfig[]): Columna[] {
  const conocidas = new Set(entidad.fields.map((f) => f.name))
  const base: CollectionFieldConfig[] = config.length
    ? config
        .filter((c) => c.visible !== false && conocidas.has(c.field))
        .slice()
        .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
    : entidad.scalarFields.filter((f) => f !== 'id').map((field) => ({ field }))
  return base.map((c) => {
    const f = entidad.fields.find((x) => x.name === c.field)
    return {
      campo: c.field,
      titulo: tituloDeColumna(c),
      tipo: tipoDeCampo(entidad, c.field),
      // Como en la configuración: se ordena y se filtra solo lo marcado, si el backend lo acepta.
      ordenable: c.sortable === true && entidad.orderFields.includes(c.field),
      filtrable: c.filterable === true && filtraEnServidor(entidad, c.field),
      muchos: aMuchos(entidad, c.field),
      destino: f?.isRelation ? f.namedType : null,
      ancho: c.width ?? null,
      editable: c.editable === true && editaEnLinea(entidad, c.field),
      autocompletar: c.autocomplete === true && Boolean(f?.isRelation),
    }
  })
}

/**
 * La vista guardada al día con las columnas vigentes: se quitan los filtros y
 * el orden de columnas que ya no se filtran u ordenan (la configuración
 * cambió), porque seguirían aplicándose sin un control para quitarlos.
 */
export function filtrosYOrdenVigentes(columnas: readonly Columna[], filtros: Record<string, unknown>, orden: OrderCondition[]): { filtros: Record<string, unknown>; orden: OrderCondition[] } {
  const filtrables = new Set(columnas.filter((c) => c.filtrable).map((c) => c.campo))
  const ordenables = new Set(columnas.filter((c) => c.ordenable).map((c) => c.campo))
  return {
    filtros: Object.fromEntries(Object.entries(filtros).filter(([campo]) => filtrables.has(campo))),
    orden: orden.filter((c) => Object.keys(c).every((campo) => ordenables.has(campo))),
  }
}

/**
 * Ancho fijo de la columna en la tabla según la configuración: un preset
 * (`xs`…`xl`) o una longitud (`12rem`, `160px`). Una fracción (`2fr`) o nada
 * dejan la columna flexible.
 */
export function anchoDeColumna(ancho: string | null | undefined): string | undefined {
  const v = ancho?.trim() ?? ''
  if (Object.hasOwn(PRESETS_ANCHO, v)) return PRESETS_ANCHO[v]
  return /^\d+(\.\d+)?(px|rem|em|ch)$/.test(v) ? v : undefined
}

/** La mutación de actualizar acepta el campo; las relaciones a muchos van en el formulario. */
function editaEnLinea(entidad: EntitySchema, campo: string): boolean {
  if (campo === 'id' || !entidad.update || SOLO_LECTURA.has(entidad.name) || aMuchos(entidad, campo)) return false
  return entidad.update.inputFields.some((i) => i.name === campo)
}

/** Alto de las filas: el que configura la entidad, o el que eligió quien mira. */
export type Densidad = 'compacta' | 'normal' | 'holgada'
const DENSIDADES: Record<NonNullable<ListOptions['density']>, Densidad> = { compact: 'compacta', normal: 'normal', comfortable: 'holgada' }
export const densidadDe = (o: ListOptions | null | undefined): Densidad => (o?.density ? DENSIDADES[o.density] : 'normal')

/**
 * Selección y edición en línea: encendidas salvo que la configuración las
 * apague. La selección solo se ofrece si hay algo que hacer con ella.
 */
export function capacidadesDelListado(o: ListOptions | null | undefined, hayAccionesEnBloque: boolean): { seleccionar: boolean; editarEnLinea: boolean } {
  return { seleccionar: o?.selectable !== false && hayAccionesEnBloque, editarEnLinea: o?.inlineEdit !== false }
}

/** Un valor de celda igual al de antes (no se guarda): vacío es null, fechas por día, relaciones por id. */
export function mismoValorDeCelda(antes: unknown, despues: unknown): boolean {
  const norm = (v: unknown): unknown => {
    if (v === undefined || v === '') return null
    if (Array.isArray(v)) return v.map(norm).join('|')
    if (v && typeof v === 'object') return idDeIri((v as { id?: unknown; value?: unknown }).id ?? (v as { value?: unknown }).value)
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10)
    if (typeof v === 'string' && v.startsWith('/api/')) return idDeIri(v)
    return v
  }
  return norm(antes) === norm(despues)
}

/** Lo que se manda al guardar una celda: la relación por su IRI, la fecha por su día, el número como número. */
export function valorEditado(entidad: EntitySchema, campo: string, v: unknown): unknown {
  const f = entidad.fields.find((x) => x.name === campo)
  if (v === '' || v === undefined) return null
  if (f?.isRelation && v && typeof v === 'object') {
    const r = v as Record<string, unknown>
    return r.id ?? r.value ?? null
  }
  if (f && (f.namedType === 'Date' || f.namedType === 'DateTime') && typeof v === 'string') return v.slice(0, 10)
  if (f && (f.namedType === 'Int' || f.namedType === 'Float') && typeof v === 'string') {
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? (f.namedType === 'Int' ? Math.trunc(n) : n) : null
  }
  return v
}

const PROPS_ETIQUETA = ['label', 'nombre', 'name', 'id'] as const

/** Texto de un valor: primitivo tal cual, objeto por `label`/`nombre`/`name`/`id`, listas unidas. */
export function etiqueta(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return v.map(etiqueta).filter(Boolean).join(', ')
  if (typeof v === 'object') {
    const r = v as Record<string, unknown>
    for (const p of PROPS_ETIQUETA) if (r[p] != null) return String(r[p])
    return ''
  }
  return String(v)
}

/** Número de un IRI (`/api/buses/12` → `12`). */
export function idDeIri(v: unknown): string {
  const s = etiqueta(v)
  return s.match(/\/(\d+)$/)?.[1] ?? s
}

const dos = (n: number) => String(n).padStart(2, '0')

function fechaLegible(s: string, conHora: boolean): string {
  const d = new Date(s)
  if (!s || Number.isNaN(d.getTime())) return s
  const dia = `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`
  if (!conHora || /^\d{4}-\d{2}-\d{2}$/.test(s)) return dia
  return `${dia} ${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/** Lo que se lee en la celda (el booleano lo pinta la vista). */
export function textoDeCelda(entidad: EntitySchema, fila: Record<string, unknown>, campo: string): string {
  const v = fila[campo]
  const p = PRESENTADORES[entidad.name]?.[campo]
  if (p && v != null && typeof v === 'object')
    return Array.isArray(v) ? v.map((x) => p.texto(x as Record<string, unknown>)).join(', ') : p.texto(v as Record<string, unknown>)
  if (campo === 'id' || campo === '_id') return idDeIri(v)
  const f = entidad.fields.find((x) => x.name === campo)
  if (typeof v === 'string' && f && (f.namedType === 'Date' || f.namedType === 'DateTime')) return fechaLegible(v, f.namedType === 'DateTime')
  if (typeof v === 'string' && f?.namedType === 'Time') return v.slice(11, 16) || v.slice(0, 5)
  return etiqueta(v)
}

export const filtroVacio = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

/** Valor de un filtro de fecha: los extremos como `yyyy-mm-dd`. */
export interface RangoFechas {
  desde?: string
  hasta?: string
}

/**
 * Los filtros de la vista (`campo → valor`) como argumentos de la colección.
 * Con `o` y más de un filtro, `_combinar: "or"` si la colección lo acepta.
 */
export function aFiltrosDelServidor(entidad: EntitySchema, filtros: Record<string, unknown>, modo: 'y' | 'o' = 'y'): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  let activos = 0
  for (const [campo, v] of Object.entries(filtros)) {
    if (filtroVacio(v)) continue
    const tipo = tipoDeCampo(entidad, campo)
    const a = argsDeFiltro(entidad, campo)
    const antes = Object.keys(out).length
    if (tipo === 'fecha') {
      const r = v as RangoFechas
      if (a.desde && r.desde) out[a.desde] = r.desde
      // El día de "hasta" entra completo.
      if (a.hasta && r.hasta) out[a.hasta] = r.hasta.length === 10 ? `${r.hasta}T23:59` : r.hasta
    } else if (a.lista) {
      out[a.lista] = Array.isArray(v) ? v : [v]
    } else if (a.unico) {
      const x = Array.isArray(v) ? v[0] : v
      out[a.unico] = tipo === 'booleano' ? x === true || x === 'true' : tipo === 'numero' && !Number.isNaN(Number(x)) ? Number(x) : x
    }
    if (Object.keys(out).length > antes) activos += 1
  }
  if (modo === 'o' && activos > 1 && entidad.filterArgs.some((x) => x.name === COMBINAR)) out[COMBINAR] = 'or'
  return out
}

export type Direccion = 'asc' | 'desc' | null

export function direccionDe(orden: OrderCondition[], campo: string): Direccion {
  const d = orden[0]?.[campo]
  return d === 'ASC' ? 'asc' : d === 'DESC' ? 'desc' : null
}

/** Sin orden → ascendente → descendente → sin orden. */
export function siguienteOrden(orden: OrderCondition[], campo: string): OrderCondition[] {
  const d = direccionDe(orden, campo)
  if (d === null) return [{ [campo]: 'ASC' }]
  if (d === 'asc') return [{ [campo]: 'DESC' }]
  return []
}

/**
 * El orden que se pide: solo campos que el backend ordena, y desempate por
 * `id` en la misma dirección para que las páginas no se mezclen.
 */
export function ordenParaPedir(entidad: EntitySchema, orden: OrderCondition[]): OrderCondition[] {
  if (!entidad.orderInput) return []
  const validos = orden.filter((c) => Object.keys(c).every((f) => entidad.orderFields.includes(f)))
  const dir = validos[0] ? Object.values(validos[0])[0] : undefined
  if (!dir || !entidad.orderFields.includes('id') || validos.some((c) => 'id' in c)) return validos
  return [...validos, { id: dir }]
}

/** Qué ofrece el listado: lo configurado, recortado por lo que la entidad y el permiso dejan. */
export function opcionesDelListado(
  entidad: EntitySchema,
  o: ListOptions | null | undefined,
  permiso: { editar: boolean; eliminar: boolean },
): { crear: boolean; editar: boolean; eliminar: boolean } {
  const lectura = SOLO_LECTURA.has(entidad.name)
  return {
    crear: !lectura && o?.create !== false && Boolean(entidad.create) && permiso.editar,
    editar: !lectura && o?.edit !== false && Boolean(entidad.update) && permiso.editar,
    eliminar: !lectura && o?.delete !== false && Boolean(entidad.delete) && permiso.eliminar,
  }
}

/** `BoletoAsiento` → `boleto-asiento`. */
export const slugDeEntidad = (nombre: string) => nombre.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

/** `boleto-asiento` → `BoletoAsiento` (un nombre ya en PascalCase pasa igual). */
export const entidadDeSlug = (slug: string) =>
  slug
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_ ]+/g, ' ')
    .trim()
    .split(' ')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('')
