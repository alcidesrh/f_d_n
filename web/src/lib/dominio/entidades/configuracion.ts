/** Configuración de presentación de una entidad (`GET /api/me/configuracion/{Entidad}`, ADR-043). */

export interface CollectionFieldConfig {
  field: string
  label?: string | null
  position?: number
  visible?: boolean
  sortable?: boolean | null
  filterable?: boolean | null
  autocomplete?: boolean | null
  editable?: boolean | null
  width?: string | null
}

export interface FormFieldConfig {
  field?: string
  label?: string | null
  position?: number
  visible?: boolean
}

export interface ListOptions {
  pageSize?: number
  pageSizes?: number[]
  filterMode?: 'and' | 'or'
  density?: 'compact' | 'normal' | 'comfortable'
  selectable?: boolean
  create?: boolean
  edit?: boolean
  delete?: boolean
  inlineEdit?: boolean
}

export interface ConfiguracionEntidad {
  entityClass?: string
  listConfig?: { id: number; nombre: string } | null
  collectionFieldConfig?: CollectionFieldConfig[]
  formFields?: FormFieldConfig[]
  listOptions?: ListOptions | null
}
