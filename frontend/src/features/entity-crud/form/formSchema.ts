/**
 * Serializador puro: EntitySchema (metadata aplanada de API Platform) →
 * FormKit Schema en sintaxis corta (`{ $formkit: '<CustomInput>', ... }`).
 *
 * Los nodos resultantes son JSON-plano (sin funciones), listos para
 * `<FormKit type="form" :schema="...">`. Las opciones de relaciones se
 * inyectan desde fuera (`relationOptions`) porque requieren fetch previo de
 * `getEntity(target).loadFullList()`.
 */

import type { FormKitSchemaNode } from '@formkit/core'
import type { AgnosticOption } from '@/core/graphql/types'
import { isIconRelation } from './iconRelation'

/** Shape común de `EntityFieldSchema` y `SchemaInputField` (lo que pide el form). */
export interface FormFieldSource {
  name: string
  namedType: string
  kind: string
  required: boolean
  isList: boolean
  isRelation: boolean
  enumValues: string[]
  /** Label configurado (`formFields`); tiene prioridad sobre `labels` y el humanizado. */
  label?: string
}

export interface SerializeFormOptions {
  /** `create` oculta `id`; `update` lo muestra deshabilitado. */
  mode?: 'create' | 'update'
  /** Labels por campo; por defecto se humaniza el nombre (`createdAt` → `Created At`). */
  labels?: Record<string, string>
  /** Options por campo de relación (de `loadFullList`): `{ id: IRI, label }`. */
  relationOptions?: Record<string, AgnosticOption[]>
  /**
   * Options fijas de un campo que no es relación (p. ej. códigos de capacidad,
   * `fieldOptions.ts`): con ellas el campo se elige de la lista, con `Select`
   * o, si guarda una lista, `MultiSelect`.
   */
  fieldOptions?: Record<string, FieldOption[]>
  /** Valores iniciales por campo (ya hidratados, ver `hydrateInitialValues`). */
  values?: Record<string, unknown>
  /** Sufijo de `key` para remontar el formulario (reset sin perder estado viejo). */
  resetKey?: string | number
}

export interface FieldOption {
  label: string
  value: string
}

const PASSWORD_RE = /password|clave|contrasena|secret/i
const TEXTAREA_RE = /descripcion|observacion|nota|comentario|contenido|texto|mensaje|bio|motivo/i
const EMAIL_RE = /email|correo/i
const URL_RE = /url|website|sitio/i

export function humanizeLabel(name: string): string {
  return name
    .replace(/^_+/, '')
    .replace(/[_-]+(.)/g, (_, c: string) => ` ${c.toUpperCase()}`)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^\w/, (c) => c.toUpperCase())
}

export function capitalizeLabel(label: string): string {
  return label.replace(/^\w/, (c) => c.toUpperCase())
}

/**
 * Relaciones a-muchos que se editan con `TransferList` (dos conjuntos con
 * arrastre entre ellos) en vez de `MultiSelect`. Clave = entidad en PascalCase.
 */
export const TRANSFER_LIST_FIELDS: Record<string, string[]> = {
  Role: ['permisos', 'actions'],
}

export function isTransferListField(entityName: string, entry: FormFieldSource): boolean {
  return entry.isRelation && entry.isList && (TRANSFER_LIST_FIELDS[entityName]?.includes(entry.name) ?? false)
}

/** ¿El campo guarda una lista? Una relación a-muchos o un arreglo JSON (`Iterable` en GraphQL). */
export function guardaLista(entry: FormFieldSource): boolean {
  return entry.isList || entry.namedType === 'Iterable'
}

export function inferInputType(entry: FormFieldSource): string {
  if (isIconRelation(entry)) return 'IconPicker'
  // Escalar `IconName` del backend (`#[IconName]`, p. ej. `Enclave.icon`): el nombre del ícono, sin relación.
  if (entry.namedType === 'IconName') return 'IconPicker'
  // Escalar `Color` del backend (`#[Color]`, p. ej. `Empresa.color`): una rampa de la paleta.
  if (entry.namedType === 'Color') return 'ColorPicker'
  if (entry.isRelation) return entry.isList ? 'MultiSelect' : 'Select'
  if (entry.kind === 'ENUM') return 'Select'
  if (entry.namedType === 'Boolean') return 'ToggleSwitch'
  // Escalar `Time` del backend (columnas TIME): `HH:mm`, no una fecha.
  if (entry.namedType === 'Time') return 'InputTime'
  if (entry.namedType === 'Date' || entry.namedType === 'DateTime') return 'DatePicker'
  if (entry.namedType === 'Int' || entry.namedType === 'Float') return 'InputNumber'
  if (PASSWORD_RE.test(entry.name)) return 'Password'
  if (TEXTAREA_RE.test(entry.name)) return 'TextArea'
  return 'InputText'
}

export function buildFieldOptions(
  entry: FormFieldSource,
  fullList: AgnosticOption[],
): Array<{ label: string; value: string }> {
  if (entry.isRelation)
    return fullList.map((option) => ({
      label: option.label,
      value: option.value ?? option.id ?? '',
    }))
  return entry.enumValues.map((value) => ({
    label: capitalizeLabel(value),
    value,
  }))
}

export function validationFor(entry: FormFieldSource): string | undefined {
  const rules: string[] = []
  if (entry.required) rules.push('required')
  if (entry.namedType === 'Int' || entry.namedType === 'Float') rules.push('number')
  if (EMAIL_RE.test(entry.name)) rules.push('email')
  if (URL_RE.test(entry.name)) rules.push('url')
  return rules.length > 0 ? rules.join('|') : undefined
}

export function hydrateInitialValues(
  fields: FormFieldSource[],
  item: Record<string, unknown> | null | undefined,
  mode: 'create' | 'update' = 'create',
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!item) return out
  const byName = new Map(fields.map((field) => [field.name, field]))
  for (const [key, raw] of Object.entries(item)) {
    if (key === 'clientMutationId') continue
    if (key === 'id' && mode === 'create') continue
    const field = byName.get(key)
    if (!field) continue
    if (field.isRelation) {
      out[key] = relationValue(raw, field.isList)
      continue
    }
    if (/date/i.test(field.namedType) && typeof raw === 'string') {
      const date = new Date(`${raw.slice(0, 10)}T00:00:00`)
      if (!Number.isNaN(date.getTime())) out[key] = date
      continue
    }
    out[key] = raw
  }
  return out
}

/**
 * Payload de guardado: solo los campos del formulario visible (`fields`). Los
 * valores vienen de `data` (todo el formulario de FormKit); lo que no es campo
 * del formulario no se envía.
 */
export function serializeSubmitValue(
  fields: FormFieldSource[],
  data: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const field of fields) {
    if (!(field.name in data)) continue
    out[field.name] = serializeFieldValue(field, data[field.name])
  }
  return out
}

function serializeFieldValue(field: FormFieldSource, value: unknown): unknown {
  if (field.isRelation) return relationValue(value, field.isList)
  if (field.namedType === 'Time') return toTimeOnly(value)
  if (!/date/i.test(field.namedType)) return value
  if (value instanceof Date && !Number.isNaN(value.getTime())) return toDateOnly(value)
  // Un campo vacío (p. ej. una fecha opcional) va como null: "" no es una fecha válida para el backend.
  if (typeof value === 'string') return value.trim() === '' ? null : value.slice(0, 10)
  return value
}

/** `HH:mm` para el escalar `Time`: el `<input type="time">` puede traer segundos y da "" al vaciarlo (→ null). */
function toTimeOnly(value: unknown): unknown {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  }
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim().slice(0, 5)
  return value
}

export function serializeEntityForm(
  entityName: string,
  fields: FormFieldSource[],
  opts: SerializeFormOptions = {},
): FormKitSchemaNode[] {
  const mode = opts.mode ?? 'create'
  const nodes: FormKitSchemaNode[] = []
  for (const entry of fields) {
    const node = buildFieldNode(entityName, entry, {
      ...opts,
      mode,
    })
    if (isFullWidth(entry)) {
      nodes.push({
        $el: 'div',
        attrs: { class: 'form-fluid w-full @xl:col-span-2' },
        children: [node],
      } as FormKitSchemaNode)
    } else {
      nodes.push(node)
    }
  }
  return layoutNodes(nodes)
}

function isFullWidth(entry: FormFieldSource): boolean {
  return TEXTAREA_RE.test(entry.name)
}

function toDateOnly(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function relationId(entry: unknown): unknown {
  if (entry === null || entry === undefined) return null
  if (typeof entry === 'string' || typeof entry === 'number') return entry
  if (typeof entry === 'object') {
    const record = entry as Record<string, unknown>
    return record['@id'] ?? record.id ?? record.value ?? null
  }
  return entry
}

function relationValue(raw: unknown, isList: boolean): unknown {
  if (isList && Array.isArray(raw)) {
    return raw
      .map((item) => relationId(item))
      .filter((value) => value !== null && value !== undefined)
  }
  return relationId(raw)
}

function buildFieldNode(
  entityName: string,
  entry: FormFieldSource,
  opts: Required<Pick<SerializeFormOptions, 'mode'>> & SerializeFormOptions,
): FormKitSchemaNode {
  // `name` es la clave del valor enviado (debe ser el campo real); el label
  // configurado solo cambia el texto visible.
  const name = entry.name
  const fijas = entry.isRelation ? undefined : opts.fieldOptions?.[name]
  const inputType = fijas ? (guardaLista(entry) ? 'MultiSelect' : 'Select') : isTransferListField(entityName, entry) ? 'TransferList' : inferInputType(entry)
  const node: Record<string, unknown> = {
    key: `${entityName}.${name}${opts.resetKey !== undefined ? `_${String(opts.resetKey)}` : ''}`,
    $formkit: inputType,
    name,
    label: capitalizeLabel(entry.label ?? opts.labels?.[name] ?? humanizeLabel(name)),
  }
  const validation = validationFor(entry)
  if (validation) node.validation = validation
  const hydrated = opts.values?.[name]
  if (hydrated !== undefined && hydrated !== null) node.value = hydrated
  const isId = name === 'id' || name === '_id'

  switch (inputType) {
    case 'Select':
      node.options = fijas ?? buildFieldOptions(entry, opts.relationOptions?.[name] ?? [])
      node.filter = true
      node.showClear = true
      node.placeholder = 'Selecciona…'
      node.optionLabel = 'label'
      node.optionValue = 'value'
      break
    case 'MultiSelect':
      node.options = fijas ?? buildFieldOptions(entry, opts.relationOptions?.[name] ?? [])
      node.filter = true
      node.display = 'chip'
      node.placeholder = 'Selecciona…'
      node.optionLabel = 'label'
      node.optionValue = 'value'
      node.showClear = true
      break
    case 'TransferList':
      node.options = buildFieldOptions(entry, opts.relationOptions?.[name] ?? [])
      break
    case 'DatePicker':
      node.dateFormat = 'dd/mm/yy'
      node.showIcon = true
      node.showClear = true
      break
    case 'InputNumber':
      if (entry.namedType === 'Int') {
        node.minFractionDigits = 0
        node.maxFractionDigits = 0
      }
      break
    case 'Password':
      node.toggleMask = true
      node.feedback = false
      break
    case 'TextArea':
      node.autoResize = true
      node.rows = 3
      break
    case 'InputText':
      if (isId && opts.mode === 'update') node.disabled = true
      break
  }
  return node as FormKitSchemaNode
}

function layoutNodes(nodes: FormKitSchemaNode[]): FormKitSchemaNode[] {
  const rows: FormKitSchemaNode[] = []
  let row: FormKitSchemaNode[] = []
  const flush = () => {
    if (row.length === 0) return
    rows.push({
      $el: 'div',
      // Container query (`@container` en EntityForm): dos columnas cuando el formulario mide ≥ 36rem.
      attrs: { class: 'grid grid-cols-1 @xl:grid-cols-2 gap-x-6 @xl:gap-x-12 w-full max-w-[53rem] m-auto justify-items-center' },
      children: row,
    } as FormKitSchemaNode)
    row = []
  }
  for (const node of nodes) {
    row.push(node)
    if (row.length === 2) flush()
  }
  flush()
  return rows
}
