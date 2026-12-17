/**
 * El formulario genérico de una entidad (`/form/:entity/:id?`), sin DOM: qué
 * campos lleva, con qué control se edita cada uno, cómo se validan, cómo se
 * cargan los valores de un registro y cómo se arma lo que se guarda.
 *
 * Los valores del formulario son los de los controles nativos: texto, fechas
 * `yyyy-mm-dd`, horas `HH:mm`, booleanos, IRIs (o listas de IRIs) para las
 * relaciones y listas de textos para los arreglos.
 */
import type { FormFieldConfig } from './configuracion.ts'
import type { EntitySchema, MutationSchema, SchemaInputField } from './tipos.ts'

export type Control =
  | 'texto'
  | 'area'
  | 'clave'
  | 'correo'
  | 'url'
  | 'entero'
  | 'decimal'
  | 'fecha'
  | 'hora'
  | 'booleano'
  | 'opciones'
  | 'relacion'
  | 'color'
  | 'icono'
  | 'lista'

export interface CampoFormulario {
  nombre: string
  etiqueta: string
  control: Control
  requerido: boolean
  /** Relación a muchos u opciones múltiples. */
  multiple: boolean
  /** Entidad de la relación. */
  destino: string | null
  /** Valores del ENUM. */
  valores: string[]
  /** Ocupa el ancho completo (las áreas de texto). */
  ancho: boolean
}

const CLAVE = /password|clave|contrasena|secret/i
const AREA = /descripcion|observacion|nota|comentario|contenido|texto|mensaje|bio|motivo/i
const CORREO = /email|correo/i
const URL_RE = /url|website|sitio/i

export function humanizar(nombre: string): string {
  const w = nombre
    .replace(/^_+/, '')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
  return w.charAt(0).toUpperCase() + w.slice(1)
}

export interface EntradaFormulario {
  nombre: string
  etiqueta?: string
}

/**
 * Los campos de referencia: los `formFields` visibles y en su orden; sin
 * configuración, todos los campos de la entidad menos las subcolecciones.
 */
export function entradasDelFormulario(config: FormFieldConfig[], entidad: EntitySchema): EntradaFormulario[] {
  if (config.length === 0) return entidad.fields.filter((f) => !f.isSubcollection).map((f) => ({ nombre: f.name }))
  return config
    .filter((c) => c.visible !== false && typeof c.field === 'string' && c.field)
    .slice()
    .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
    .map((c) => ({ nombre: c.field as string, ...(c.label ? { etiqueta: c.label } : {}) }))
}

/** Solo lo que la mutación acepta: sin `clientMutationId`, sin `id` al crear. */
export function camposDeEntrada(entradas: EntradaFormulario[], mutacion: MutationSchema, modo: 'crear' | 'editar'): Array<SchemaInputField & { label?: string }> {
  const porNombre = new Map(mutacion.inputFields.map((f) => [f.name, f]))
  const out: Array<SchemaInputField & { label?: string }> = []
  for (const e of entradas) {
    if (e.nombre === 'clientMutationId' || e.nombre === 'id') continue
    const f = porNombre.get(e.nombre)
    if (!f) continue
    void modo
    out.push(e.etiqueta ? { ...f, label: e.etiqueta } : { ...f })
  }
  return out
}

export function controlDe(f: Pick<SchemaInputField, 'name' | 'namedType' | 'kind' | 'isRelation'>): Control {
  if (f.namedType === 'IconName') return 'icono'
  if (f.namedType === 'Color') return 'color'
  if (f.isRelation) return 'relacion'
  if (f.kind === 'ENUM') return 'opciones'
  if (f.namedType === 'Boolean') return 'booleano'
  if (f.namedType === 'Time') return 'hora'
  if (f.namedType === 'Date' || f.namedType === 'DateTime') return 'fecha'
  if (f.namedType === 'Int') return 'entero'
  if (f.namedType === 'Float') return 'decimal'
  if (f.namedType === 'Iterable') return 'lista'
  if (CLAVE.test(f.name)) return 'clave'
  if (AREA.test(f.name)) return 'area'
  if (CORREO.test(f.name)) return 'correo'
  if (URL_RE.test(f.name)) return 'url'
  return 'texto'
}

export function camposDelFormulario(entidad: EntitySchema, config: FormFieldConfig[], modo: 'crear' | 'editar', etiquetas: Record<string, string> = {}): CampoFormulario[] {
  const mutacion = modo === 'crear' ? entidad.create : entidad.update
  if (!mutacion) return []
  return camposDeEntrada(entradasDelFormulario(config, entidad), mutacion, modo).map((f) => {
    const control = controlDe(f)
    return {
      nombre: f.name,
      etiqueta: f.label ?? etiquetas[f.name] ?? humanizar(f.name),
      control,
      // Una contraseña que no se cambia se deja vacía al editar.
      requerido: f.required && !(control === 'clave' && modo === 'editar') && control !== 'booleano',
      multiple: f.isList || control === 'lista',
      destino: f.isRelation ? f.namedType : null,
      valores: f.enumValues,
      ancho: control === 'area' || control === 'lista' || (control === 'relacion' && f.isList),
    }
  })
}

const iriDe = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  if (typeof v === 'object') {
    const r = v as Record<string, unknown>
    const x = r['@id'] ?? r.id ?? r.value
    return x == null ? null : String(x)
  }
  return null
}

/** Valores del formulario a partir de un registro (o vacíos para un alta). */
export function valoresIniciales(campos: CampoFormulario[], registro: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of campos) {
    const v = registro?.[c.nombre]
    switch (c.control) {
      case 'relacion':
        out[c.nombre] = c.multiple ? (Array.isArray(v) ? v.map(iriDe).filter((x): x is string => x !== null) : []) : iriDe(v)
        break
      case 'booleano':
        out[c.nombre] = v === true
        break
      case 'fecha':
        out[c.nombre] = typeof v === 'string' ? v.slice(0, 10) : ''
        break
      case 'hora':
        out[c.nombre] = typeof v === 'string' ? (/T/.test(v) ? v.slice(11, 16) : v.slice(0, 5)) : ''
        break
      case 'lista':
        out[c.nombre] = Array.isArray(v) ? v.map(String) : []
        break
      case 'opciones':
        out[c.nombre] = c.multiple ? (Array.isArray(v) ? v : []) : (v ?? '')
        break
      case 'clave':
        out[c.nombre] = ''
        break
      default:
        out[c.nombre] = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    }
  }
  return out
}

/** Valores de la URL para un alta (`?trayecto=3`): en una relación, el id pasa a su IRI. */
export function valoresDeLaUrl(campos: CampoFormulario[], q: Pick<URLSearchParams, 'get'>, iri: (destino: string, id: string) => string): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of campos) {
    const v = q.get(c.nombre)
    if (v == null || v === '' || c.multiple) continue
    out[c.nombre] = c.control === 'relacion' && c.destino ? iri(c.destino, v) : c.control === 'booleano' ? v === 'true' || v === '1' : v
  }
  return out
}

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URL_VALIDA = /^https?:\/\/\S+$/i

/** Errores por campo, en palabras; vacío si se puede guardar. */
export function validar(campos: CampoFormulario[], v: Record<string, unknown>): Record<string, string> {
  const err: Record<string, string> = {}
  for (const c of campos) {
    const x = v[c.nombre]
    const vacio = x == null || x === '' || (Array.isArray(x) && x.length === 0)
    if (vacio) {
      if (c.requerido) err[c.nombre] = c.control === 'relacion' || c.control === 'opciones' ? 'Elige una opción.' : 'Este campo es obligatorio.'
      continue
    }
    if (c.control === 'entero' && !/^-?\d+$/.test(String(x).trim())) err[c.nombre] = 'Escribe un número entero.'
    else if (c.control === 'decimal' && Number.isNaN(Number(String(x).replace(',', '.')))) err[c.nombre] = 'Escribe un número.'
    else if (c.control === 'correo' && !CORREO_VALIDO.test(String(x).trim())) err[c.nombre] = 'Escribe un correo válido.'
    else if (c.control === 'url' && !URL_VALIDA.test(String(x).trim())) err[c.nombre] = 'Escribe una dirección que empiece con http:// o https://.'
  }
  return err
}

/**
 * Lo que se envía en la mutación: los campos del formulario, con los números
 * como números, los vacíos como `null` y la contraseña solo si se escribió.
 */
export function aEntrada(campos: CampoFormulario[], v: Record<string, unknown>, modo: 'crear' | 'editar'): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of campos) {
    if (!(c.nombre in v)) continue
    const x = v[c.nombre]
    const vacio = x == null || (typeof x === 'string' && x.trim() === '')
    switch (c.control) {
      case 'clave':
        if (!vacio) out[c.nombre] = x
        else if (modo === 'crear') out[c.nombre] = null
        break
      case 'entero':
        out[c.nombre] = vacio ? null : Number.parseInt(String(x), 10)
        break
      case 'decimal':
        out[c.nombre] = vacio ? null : Number(String(x).replace(',', '.'))
        break
      case 'booleano':
        out[c.nombre] = x === true
        break
      case 'relacion':
        out[c.nombre] = c.multiple ? (Array.isArray(x) ? x : []) : vacio ? null : x
        break
      case 'lista':
        out[c.nombre] = Array.isArray(x) ? x.map((s) => String(s).trim()).filter(Boolean) : []
        break
      case 'opciones':
        out[c.nombre] = c.multiple ? (Array.isArray(x) ? x : []) : vacio ? null : x
        break
      case 'hora':
        out[c.nombre] = vacio ? null : String(x).slice(0, 5)
        break
      case 'fecha':
        out[c.nombre] = vacio ? null : String(x).slice(0, 10)
        break
      default:
        out[c.nombre] = vacio ? null : typeof x === 'string' ? x.trim() : x
    }
  }
  return out
}

/** Etiqueta legible de un valor de ENUM (`EN_RUTA` → `En ruta`). */
export const etiquetaDeOpcion = (v: string) => humanizar(v.toLowerCase())
