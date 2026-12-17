/**
 * Lecturas y escrituras del CRUD genérico: la colección de una entidad, un
 * registro, sus mutaciones y las opciones de los selectores de relación
 * (`collectionAgnostic`).
 */
import { gql } from '#lib/api/graphql.ts'
import { http } from '#lib/api/http.ts'
import type { ConfiguracionEntidad } from '#lib/dominio/entidades/configuracion.ts'
import { buildCollectionQuery, buildItemQuery, buildMutation, type CollectionQuerySpec } from '#lib/dominio/entidades/documentos.ts'
import type { AgnosticOption, CollectionPagination, EntitySchema } from '#lib/dominio/entidades/tipos.ts'

export type Fila = Record<string, unknown>

export interface Pagina {
  filas: Fila[]
  paginacion: CollectionPagination | null
}

/** La configuración que le toca a quien tiene sesión; `null` si la entidad no se configura. */
export async function fetchConfiguracion(entidad: string): Promise<ConfiguracionEntidad | null> {
  try {
    return await http.get<ConfiguracionEntidad>(`/me/configuracion/${encodeURIComponent(entidad)}`, { silent: true })
  } catch {
    return null
  }
}

export async function fetchColeccion(e: EntitySchema, spec: CollectionQuerySpec): Promise<Pagina> {
  const { query, variables } = buildCollectionQuery(e, spec)
  const d = await gql<Record<string, unknown>>(query, variables)
  const r = d[e.queryCollection!] as Record<string, unknown> | Fila[] | null
  if (e.collectionKind === 'page-connection' && r && !Array.isArray(r)) {
    return { filas: (r.collection as Fila[]) ?? [], paginacion: r.paginationInfo as CollectionPagination }
  }
  if (e.collectionKind === 'cursor-connection' && r && !Array.isArray(r)) {
    return { filas: ((r.edges as Array<{ node: Fila }>) ?? []).map((x) => x.node), paginacion: null }
  }
  return { filas: Array.isArray(r) ? r : r ? [r as Fila] : [], paginacion: null }
}

export async function fetchRegistro(e: EntitySchema, id: string, campos?: string[]): Promise<Fila | null> {
  const { query } = buildItemQuery(e, campos ? { fields: campos } : {})
  const d = await gql<Record<string, Fila | null>>(query, { id })
  return d[e.queryItem!] ?? null
}

async function mutar(e: EntitySchema, tipo: 'create' | 'update' | 'delete', input: Record<string, unknown>, campos?: string[]): Promise<Fila> {
  const m = e[tipo]
  if (!m) throw new Error(`No se puede ${tipo === 'create' ? 'crear' : tipo === 'update' ? 'guardar' : 'eliminar'} desde aquí.`)
  const { query } = buildMutation(e, m, campos)
  const d = await gql<Record<string, Record<string, Fila>>>(query, { input })
  return d[m.field]?.[m.returnsField] ?? {}
}

export const crearRegistro = (e: EntitySchema, input: Record<string, unknown>) => mutar(e, 'create', input, Object.keys(input))
export const guardarRegistro = (e: EntitySchema, input: Record<string, unknown>) => mutar(e, 'update', input, Object.keys(input).filter((k) => k !== 'id'))
export const eliminarRegistro = (e: EntitySchema, iri: string) => mutar(e, 'delete', { id: iri })

export interface Opcion {
  valor: string
  etiqueta: string
}

const aOpciones = (data: unknown): Opcion[] =>
  (Array.isArray(data) ? (data as AgnosticOption[]) : []).map((o) => ({ valor: String(o.value ?? o.id ?? ''), etiqueta: o.label }))

const completas = new Map<string, Promise<Opcion[]>>()

/** Todas las opciones de una entidad (se recuerdan mientras la pestaña esté abierta). */
export function opcionesDe(entidad: string): Promise<Opcion[]> {
  let p = completas.get(entidad)
  if (!p) {
    p = gql<{ collectionAgnostic: { data: unknown } }>(`query Opciones($resource: String!) { collectionAgnostic(resource: $resource) { data } }`, { resource: entidad }).then((d) =>
      aOpciones(d.collectionAgnostic?.data),
    )
    p.catch(() => completas.delete(entidad))
    completas.set(entidad, p)
  }
  return p
}

/** Unas pocas opciones: las que coinciden con `buscar`, o las de `ids` (para mostrar lo ya elegido). */
export async function buscarOpciones(entidad: string, args: { buscar?: string; ids?: string[]; limite?: number }): Promise<Opcion[]> {
  const d = await gql<{ collectionAgnostic: { data: unknown } }>(
    `query BuscarOpciones($resource: String!, $search: String, $ids: [String], $limit: Int) { collectionAgnostic(resource: $resource, search: $search, ids: $ids, limit: $limit) { data } }`,
    { resource: entidad, search: args.buscar, ids: args.ids, limit: args.limite ?? 20 },
  )
  return aOpciones(d.collectionAgnostic?.data)
}

/** Al guardar o eliminar, las opciones de esa entidad se vuelven a pedir. */
export const olvidarOpciones = (entidad: string) => completas.delete(entidad)

/** Capacidades que se eligen en los tipos de afectación (`owner`, `target`, `escalamiento`). */
let capacidades: Promise<Opcion[]> | null = null
export function opcionesFijas(entidad: string, campo: string): Promise<Opcion[] | null> {
  if (entidad !== 'TipoAfectacion' || !['owner', 'target', 'escalamiento'].includes(campo)) return Promise.resolve(null)
  capacidades ??= http
    .get<Array<{ codigo: string; nombre: string; area: string }>>('/afectaciones/capacidades', { silent: true })
    .then((c) => c.map((x) => ({ valor: x.codigo, etiqueta: `${x.area}: ${x.nombre}` })))
  capacidades.catch(() => (capacidades = null))
  return capacidades
}
