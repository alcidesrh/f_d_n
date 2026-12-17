/**
 * Menús del usuario (`GET /api/me/menus`), ya podados por el backend. Cada
 * ítem nombra una pantalla por su `name`, o trae un enlace escrito a mano.
 */
import { http } from '#lib/api/http.ts'
import { enlace } from '#lib/pantallas.ts'

export const AREAS = ['sidebar_left', 'topbar_right', 'sidebar_right'] as const
export type Area = (typeof AREAS)[number]

export interface NavRoute {
  id: number
  name: string | null
  path: string | null
  params: string[]
}

export interface NavItem {
  id: number
  label: string
  icon: string | null
  route: NavRoute | null
  path: string | null
  children: NavItem[]
}

export interface NavMenu {
  id: number
  nombre: string
  items: NavItem[]
}

const vacias = (): Record<Area, NavMenu[]> => ({ sidebar_left: [], topbar_right: [], sidebar_right: [] })

/**
 * A dónde lleva un ítem: su enlace tal cual, o la pantalla por nombre. Una
 * pantalla que exige parámetros (el ítem no los guarda) o que no existe no
 * navega: el ítem se muestra apagado en lugar de romperse.
 */
export function destinoDeItem(item: NavItem): string | null {
  if (item.path) return item.path
  const r = item.route
  if (!r?.name || r.params.length > 0) return null
  return enlace(r.name)
}

class Menus {
  areas = $state(vacias())
  cargados = $state(false)

  async cargar() {
    try {
      this.areas = { ...vacias(), ...(await http.get<Partial<Record<Area, NavMenu[]>>>('/me/menus', { silent: true })) }
    } catch {
      this.areas = vacias()
    } finally {
      this.cargados = true
    }
  }
}

export const menus = new Menus()
