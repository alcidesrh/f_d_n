/** El croquis de un bus (`BusCroquisController`). Ids numéricos de `Bus`. */
import { http } from '#lib/api/http.ts'
import type { ElementoCroquis, PlantillaCroquis } from '#lib/dominio/croquis/types.ts'

/** Id numérico de un IRI o id (`/api/buses/7` → 7). */
export const busIdNumerico = (id: string | number) => Number(String(id).split('/').pop())

export const fetchCroquis = async (busId: number) => (await http.get<{ elementos: ElementoCroquis[] }>(`/buses/${busId}/croquis`)).elementos

/** Reemplaza el croquis del bus; devuelve el guardado (con ids nuevos). */
export async function guardarCroquis(busId: number, elementos: readonly ElementoCroquis[]): Promise<ElementoCroquis[]> {
  const body = {
    elementos: elementos.map((e) =>
      e.tipo === 'asiento'
        ? { tipo: e.tipo, id: e.id, numero: e.numero, clase: e.clase, planta: e.planta, fila: e.fila, columna: e.columna }
        : { tipo: e.tipo, id: e.id, planta: e.planta, fila: e.fila, columna: e.columna },
    ),
  }
  return (await http.put<{ elementos: ElementoCroquis[] }>(`/buses/${busId}/croquis`, body)).elementos
}

export const fetchPlantillas = () => http.get<PlantillaCroquis[]>('/croquis/plantillas')

/**
 * Croquis que no se guardó tras crear su bus: el formulario pasa a la
 * edición del bus nuevo, que lo recupera una vez.
 */
const pendientes = new Map<number, ElementoCroquis[]>()
export const guardarPendiente = (busId: number, elementos: ElementoCroquis[]) => void pendientes.set(busId, elementos)
export function recuperarPendiente(busId: number): ElementoCroquis[] | null {
  const e = pendientes.get(busId) ?? null
  pendientes.delete(busId)
  return e
}
