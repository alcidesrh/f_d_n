/**
 * Operaciones de datos de una entidad sobre su store: leen el estado del
 * listado (paginación, filtros, orden, columnas) y escriben el resultado
 * (`items`, `item`, `pagination`, `fullList`). Sin estado propio.
 */
import { graphql } from '@/core/graphql/client'
import { toMutationInput } from '@/core/graphql/documents'
import type {
  AgnosticOption,
  CollectionResult,
  EntitySchema,
  MutationSchema,
  OrderCondition,
} from '@/core/graphql/types'
import { selectionsFor } from './columnPresenters'
import { useSchemaStore } from './schema'
import type { EntityStore } from './types'

const idOf = (item: unknown) => (item as { id?: unknown } | null)?.id

/**
 * Un orden sobre un campo que se repite (una fecha: muchas salidas por día) no
 * fija el orden entre iguales, y cada página puede salir distinta. Se desempata
 * por `id` en la misma dirección.
 */
function conDesempate(order: OrderCondition[], entity: EntitySchema): OrderCondition[] {
  const dir = order[0] ? Object.values(order[0])[0] : undefined
  if (!dir || !entity.orderFields.includes('id') || order.some((cond) => 'id' in cond)) return order
  return [...order, { id: dir }]
}

function mutationOf(entity: EntitySchema, kind: 'create' | 'update' | 'delete'): MutationSchema {
  const mutation = entity[kind]
  if (!mutation) throw new Error(`"${entity.name}" no expone ${kind}`)
  return mutation
}

function toInput(entity: EntitySchema, kind: 'create' | 'update', data: Record<string, unknown>) {
  return toMutationInput(entity, mutationOf(entity, kind), data, useSchemaStore().entities)
}

export const repository = {
  async item<T>(store: EntityStore<T>, id: string | number, fields?: string[]): Promise<T> {
    store.item = await graphql.item<T>(useSchemaStore().require(store.name), id, fields)
    return store.item
  },

  /**
   * Página actual del listado. Pide solo las columnas visibles (+ `id`) y solo
   * condiciones de orden sobre campos que el backend acepta. Las entidades sin
   * paginación (sin `store.pagination`) se cargan completas.
   */
  async collection<T>(store: EntityStore<T>): Promise<CollectionResult<T>> {
    const entity = useSchemaStore().require(store.name)
    const visible = store.columns.filter((col) => col.visible !== false).map((col) => col.field)
    const fields = visible.length > 0 ? [...new Set(['id', ...visible])] : undefined
    const order = entity.orderInput
      ? conDesempate(
          store.order.filter((cond) =>
            Object.keys(cond).every((field) => entity.orderFields.includes(field)),
          ),
          entity,
        )
      : []
    const page = store.pagination

    const result = await graphql.collection<T>(entity, {
      ...(page ? { currentPage: page.currentPage, itemsPerPage: page.itemsPerPage } : {}),
      // Columnas y filtro a la medida son excluyentes: a lo sumo uno trae algo.
      filters: { ...store.filters, ...store.customFilter?.args },
      order,
      fields,
      selections: fields ? selectionsFor(entity.name, fields) : undefined,
    })
    store.items = result.items
    if (page)
      store.pagination = {
        ...result.pagination,
        itemsPerPage: page.itemsPerPage || result.pagination.itemsPerPage,
      }
    return result
  },

  /**
   * El retorno trae solo los campos enviados: el listado ya cargado se vuelve a
   * leer (un registro nuevo no tiene las demás columnas).
   */
  async create<T>(store: EntityStore<T>, data: Record<string, unknown>): Promise<T> {
    const entity = useSchemaStore().require(store.name)
    const input = toInput(entity, 'create', data)
    const created = await graphql.create<T>(entity, input, Object.keys(input))
    store.item = created
    if (store.items.length) void repository.collection(store)
    if (store.fullList.length) void repository.fullList(store, { force: true })
    return created
  },

  /** El retorno trae solo los campos enviados: se fusiona con el registro que ya hay. */
  async update<T>(store: EntityStore<T>, data: Record<string, unknown>): Promise<T> {
    const entity = useSchemaStore().require(store.name)
    const input = toInput(entity, 'update', data)
    const updated = await graphql.update<T>(entity, input, Object.keys(input))
    const id = idOf(updated)
    const fusionar = <X>(item: X): X => (id !== undefined && idOf(item) === id ? { ...item, ...updated } : item)
    store.item = id !== undefined && idOf(store.item) === id ? fusionar(store.item) : updated
    store.items = store.items.map(fusionar)
    return updated
  },

  async delete<T>(store: EntityStore<T>, id: string | number): Promise<T> {
    const entity = useSchemaStore().require(store.name)
    mutationOf(entity, 'delete')
    const deleted = await graphql.delete<T>(entity, id)
    store.items = store.items.filter((item) => idOf(item) !== id)
    if (idOf(store.item) === id) store.item = null
    return deleted
  },

  /** Todos los registros como `{ value: IRI, label }` (options de relaciones); cacheado en el store. */
  async fullList<T>(store: EntityStore<T>, { force = false } = {}): Promise<AgnosticOption[]> {
    if (!force && store.fullList.length > 0) return store.fullList
    store.fullList = await graphql.agnosticList(store.name)
    return store.fullList
  },
}
