/**
 * Transporte del editor de menús (ADR-018): menús, ítems y catálogos por
 * GraphQL (ids como IRI); el árbol de cada menú y la distribución por área
 * por REST (ids numéricos).
 */
import { gql } from '#lib/api/graphql.ts'
import { http } from '#lib/api/http.ts'
import type { TreeNode } from '#lib/dominio/esquema/outline.ts'
import type { BorradorItem, DistribucionDto, ItemMenuDto, MenuDto, RolDto, RutaDto } from '#lib/dominio/menus/editor.ts'

const RUTA = 'id nombre vueRouteName path params'
const ITEM = `id nombre icon { id icon } route { ${RUTA} } path`
const MENU = 'id nombre roles { id nombre }'

export interface CatalogoMenus {
  menus: MenuDto[]
  menuItems: ItemMenuDto[]
  roles: RolDto[]
  vueRoutes: RutaDto[]
}

export async function fetchCatalogoMenus(): Promise<CatalogoMenus> {
  const d = await gql<Partial<CatalogoMenus>>(`query MenuBuilderCatalog { menus { ${MENU} } menuItems { ${ITEM} } roles { id nombre } vueRoutes { ${RUTA} } }`)
  return { menus: d.menus ?? [], menuItems: d.menuItems ?? [], roles: d.roles ?? [], vueRoutes: d.vueRoutes ?? [] }
}

async function mutar<T>(operacion: string, campo: string, seleccion: string, input: Record<string, unknown>): Promise<T> {
  const d = await gql<Record<string, Record<string, T> | null>>(`mutation($input: ${operacion}Input!) { ${operacion}(input: $input) { ${campo} { ${seleccion} } } }`, { input })
  const r = d[operacion]?.[campo]
  if (!r) throw new Error('El servidor no devolvió el registro.')
  return r
}

export const guardarMenu = (input: { id?: string; nombre: string; roles: string[] }) => mutar<MenuDto>(input.id ? 'updateMenu' : 'createMenu', 'menu', MENU, input)
export const eliminarMenu = (id: string) => mutar<{ id: string }>('deleteMenu', 'menu', 'id', { id })
export const guardarItem = (input: Omit<BorradorItem, 'icon'> & { icon: string | null }) => mutar<ItemMenuDto>(input.id ? 'updateMenuItem' : 'createMenuItem', 'menuItem', ITEM, input)
export const eliminarItem = (id: string) => mutar<{ id: string }>('deleteMenuItem', 'menuItem', 'id', { id })

/** IRI del `Icon` con ese nombre; lo crea si no existe (`MenuItem.icon` es una relación). */
export async function asegurarIcono(nombre: string): Promise<string> {
  const d = await gql<{ icons: { collection: Array<{ id: string; icon: string }> } | Array<{ id: string; icon: string }> }>(
    'query MenuBuilderIcon($icon: String!) { icons(icon: $icon, itemsPerPage: 50) { collection { id icon } } }',
    { icon: nombre },
  )
  const lista = Array.isArray(d.icons) ? d.icons : (d.icons?.collection ?? [])
  const hallado = lista.find((i) => i.icon === nombre)
  if (hallado) return hallado.id
  return (await mutar<{ id: string }>('createIcon', 'icon', 'id', { icon: nombre, name: nombre })).id
}

export const fetchArbol = (menu: number) => http.get<TreeNode[]>(`/menus/${menu}/tree`)
export const guardarArbol = (menu: number, arbol: TreeNode[]) => http.put<TreeNode[]>(`/menus/${menu}/tree`, arbol)
export const fetchDistribucion = () => http.get<DistribucionDto>('/menu-layout')
export const guardarDistribucion = (d: Partial<DistribucionDto>) => http.put<DistribucionDto>('/menu-layout', d)
