/**
 * Reglas del editor de menús (ADR-018): ítems navegables (una pantalla, un
 * enlace escrito a mano o un grupo que solo agrupa) y la distribución de
 * menús por área del armazón.
 */
import type { Area } from '#lib/estado/menus.svelte.ts'

export interface RolDto {
  id: string
  nombre: string
}

export interface RutaDto {
  id: string
  nombre: string
  vueRouteName: string | null
  path: string | null
  params: string[] | null
}

export interface ItemMenuDto {
  id: string
  nombre: string
  icon: { id: string; icon: string } | null
  /** Nula en un enlace o un grupo. */
  route: RutaDto | null
  /** Enlace escrito a mano; nulo si va a una pantalla o es un grupo. */
  path: string | null
}

export interface MenuDto {
  id: string
  nombre: string
  roles: RolDto[]
}

export type DistribucionDto = Record<Area, number[]>

export interface BorradorItem {
  id?: string
  nombre: string
  /** Nombre de Material Symbols; el `Icon` se busca o se crea al guardar. */
  icon: string | null
  /** IRI de la ruta. */
  route: string | null
  path: string | null
}

export type TipoDestino = 'ruta' | 'enlace' | 'grupo'

/** Id numérico de un IRI (`/api/menus/7` → 7). */
export const idDeIri = (iri: string) => Number(iri.split('/').pop())

/** Como el backend (`MenuItem::$path`): barra inicial y sin espacios. */
export const enlaceValido = (path: string | null | undefined) => /^\/\S*$/.test((path ?? '').trim())

/** Un ítem guardado sin destino es un grupo; uno nuevo empieza como pantalla. */
export function tipoDe(b: BorradorItem): TipoDestino {
  if (b.path !== null) return 'enlace'
  if (b.route !== null || !b.id) return 'ruta'
  return 'grupo'
}

export function borradorValido(b: BorradorItem, tipo: TipoDestino): boolean {
  if (!b.nombre.trim()) return false
  if (tipo === 'ruta') return Boolean(b.route)
  if (tipo === 'enlace') return enlaceValido(b.path)
  return true
}

/** Lo que se manda: solo el destino del tipo elegido. */
export function borradorPayload(b: BorradorItem, tipo: TipoDestino): BorradorItem {
  return { ...b, nombre: b.nombre.trim(), route: tipo === 'ruta' ? b.route : null, path: tipo === 'enlace' ? (b.path ?? '').trim() : null }
}

/** Lo que el ítem muestra debajo de su nombre. */
export const destinoDe = (i: ItemMenuDto | null | undefined) => i?.route?.path ?? i?.path ?? 'Solo agrupa'

/** Las rutas que un ítem puede usar: con nombre y sin parámetros, que el ítem no guarda. */
export const rutasNavegables = (rutas: readonly RutaDto[]) =>
  rutas.filter((r) => r.vueRouteName && !r.params?.length).sort((a, b) => (a.path ?? '').localeCompare(b.path ?? ''))

export const AREAS_MENU: Array<{ area: Area; nombre: string; ayuda: string }> = [
  { area: 'sidebar_left', nombre: 'Menú lateral', ayuda: 'La navegación principal, a la izquierda.' },
  { area: 'topbar_right', nombre: 'Cabecera', ayuda: 'Sus ítems con destino aparecen como accesos directos arriba.' },
  { area: 'sidebar_right', nombre: 'Panel derecho', ayuda: 'En esta versión sus ítems se encuentran con el buscador.' },
]

export const distribucionVacia = (): DistribucionDto => ({ sidebar_left: [], topbar_right: [], sidebar_right: [] })

/** Quita un menú borrado de todas las áreas. */
export const sinMenu = (d: DistribucionDto, id: number): DistribucionDto =>
  Object.fromEntries(Object.entries(d).map(([a, ids]) => [a, ids.filter((x) => x !== id)])) as DistribucionDto
