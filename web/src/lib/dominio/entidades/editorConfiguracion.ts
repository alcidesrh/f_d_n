/**
 * Reglas del editor de la configuración de una entidad (ADR-010, ADR-043):
 * columnas del listado y campos del formulario con su orden, y opciones del
 * listado. `position` no se edita a mano: es el lugar de la fila en la lista.
 */

/** Campos comunes a `CollectionFieldConfig` y `FormFieldConfig`. */
export interface CampoConfigDto {
  /** IRI del campo del formulario (lo espera la mutación) o id de la columna. */
  id: string | number
  field: string
  label: string | null
  position: number
  visible: boolean
  kind: string | null
  attrs: Record<string, unknown> | null
}

export interface ColumnaDto extends CampoConfigDto {
  id: number
  sortable: boolean | null
  filterable: boolean | null
  /** Relación con muchos registros: su filtro busca en el servidor al teclear. */
  autocomplete: boolean | null
  /** Se edita en línea en el listado. */
  editable: boolean | null
  /** Preset (`xs`…`xl`), longitud (`12rem`) o fracción (`2fr`). */
  width: string | null
}

export interface CampoFormularioDto extends CampoConfigDto {
  id: string
  groupName: string | null
}

export interface OpcionesListado {
  pageSize?: number
  pageSizes?: number[]
  density?: 'compact' | 'normal' | 'comfortable'
  filterMode?: 'and' | 'or'
  selectable?: boolean
  create?: boolean
  edit?: boolean
  delete?: boolean
  inlineEdit?: boolean
  [otra: string]: unknown
}

export interface ConfigListadoDto {
  id: number
  nombre: string
  /** Prioridad: con roles en varias, al usuario le toca la de menor posición. */
  position: number
  /** Sin roles: la ven los usuarios sin un rol asociado a otra. */
  porDefecto: boolean
  roles: number[]
  listOptions: OpcionesListado | null
  collectionFieldConfig: ColumnaDto[]
}

export interface RolOpcion {
  id: number
  nombre: string
  descripcion: string | null
}

export interface ConfigsListadoDto {
  configuraciones: ConfigListadoDto[]
  /** Roles que se pueden asociar (todos menos el base). */
  roles: RolOpcion[]
}

export interface ConfiguracionDetalleDto {
  id: string
  entityClass: string
  formFields: CampoFormularioDto[]
}

/** Valores que produce el backend en `kind`; el campo admite otros. */
export const TIPOS = ['scalar', 'date', 'list'] as const

export const PRESETS_ANCHO: Record<string, string> = { xs: '6rem', sm: '9rem', md: '13rem', lg: '18rem', xl: '26rem' }
const LONGITUD = /^\d+(\.\d+)?(px|rem|em|ch)$/
const FRACCION = /^\d+(\.\d+)?fr$/

/** ¿El listado entiende este ancho? Vacío también vale: automático. */
export function anchoValido(ancho: string | null | undefined): boolean {
  const v = ancho?.trim() ?? ''
  return v === '' || v in PRESETS_ANCHO || LONGITUD.test(v) || FRACCION.test(v)
}

/** Ordenadas por `position`, sin depender del orden de la API. */
export function ordenar<T extends { position: number }>(campos: readonly T[] | null | undefined): T[] {
  return [...(campos ?? [])].sort((a, b) => a.position - b.position)
}

/**
 * Cambia `visible` y reubica la fila como `EntityConfiguration::orderFields()`:
 * las ocultas al final; una que se muestra, al final de las visibles.
 */
export function cambiarVisible<T extends { visible: boolean }>(filas: readonly T[], indice: number, visible: boolean): T[] {
  const fila = filas[indice]
  if (!fila) return [...filas]
  const resto = filas.filter((_, i) => i !== indice)
  const primeraOculta = resto.findIndex((f) => !f.visible)
  resto.splice(visible && primeraOculta >= 0 ? primeraOculta : resto.length, 0, { ...fila, visible })
  return resto
}

/** Mueve la fila de `desde` a `hasta` (índices de la lista). */
export function mover<T>(filas: readonly T[], desde: number, hasta: number): T[] {
  const copia = [...filas]
  if (desde < 0 || desde >= copia.length || hasta < 0 || hasta >= copia.length || desde === hasta) return copia
  const [f] = copia.splice(desde, 1)
  copia.splice(hasta, 0, f!)
  return copia
}

export function columnaPayload(c: ColumnaDto, i: number): ColumnaDto {
  return {
    id: c.id,
    field: c.field,
    label: c.label || null,
    position: i + 1,
    visible: Boolean(c.visible),
    kind: c.kind || null,
    attrs: c.attrs ?? null,
    // Se encienden a mano: null y false son lo mismo, apagado.
    sortable: Boolean(c.sortable),
    filterable: Boolean(c.filterable),
    autocomplete: Boolean(c.autocomplete),
    editable: Boolean(c.editable),
    width: c.width?.trim() || null,
  }
}

export function campoPayload(c: CampoFormularioDto, i: number): CampoFormularioDto {
  return {
    id: c.id,
    field: c.field,
    label: c.label || null,
    position: i + 1,
    visible: Boolean(c.visible),
    kind: c.kind || null,
    attrs: c.attrs ?? null,
    groupName: c.groupName || null,
  }
}

/** Solo las opciones con valor: lo vacío toma el valor de siempre del listado. */
export function opcionesPayload(o: OpcionesListado): OpcionesListado | null {
  const limpias = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)))
  return Object.keys(limpias).length ? limpias : null
}

export const huellaListado = (columnas: readonly ColumnaDto[], opciones: OpcionesListado) => JSON.stringify({ c: columnas.map(columnaPayload), o: opcionesPayload(opciones) })
export const huellaFormulario = (campos: readonly CampoFormularioDto[]) => JSON.stringify(campos.map(campoPayload))

/** «10, 25, 50» → `[10, 25, 50]`; vacío borra la opción; `null` si algo no es un entero de 1 a 500. */
export function leerTamanos(texto: string): number[] | undefined | null {
  const partes = texto.split(/[\s,;]+/).filter(Boolean)
  if (!partes.length) return undefined
  const n = partes.map(Number)
  if (n.some((x) => !Number.isInteger(x) || x <= 0 || x > 500)) return null
  return [...new Set(n)].sort((a, b) => a - b)
}

/** El texto de `attrs`: un objeto JSON o nada. `undefined` si no es válido. */
export function leerAtributos(texto: string): Record<string, unknown> | null | undefined {
  const t = texto.trim()
  if (!t) return null
  try {
    const v: unknown = JSON.parse(t)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/** Roles que ya están en otra configuración: un rol va en una sola por entidad. */
export function rolesOcupados(configs: readonly ConfigListadoDto[], propia: number | null): Map<number, string> {
  const m = new Map<number, string>()
  for (const c of configs) if (c.id !== propia) for (const r of c.roles) m.set(r, c.nombre)
  return m
}
