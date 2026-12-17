/**
 * Tarifas en el mapa: leer (`/api/gestion-tarifas/*`, permiso `salida.ver`) y
 * crear, cambiar o borrar (`/api/boleto_tarifas`, `tarifa.editar` y
 * `tarifa.eliminar`; los cuerpos salen de `#lib/dominio/tarifa/edicion.ts`).
 */
import { http } from '#lib/api/http.ts'
import type { RutaTarifasMapa } from '#lib/dominio/tarifa/mapa.ts'

export const fetchTarifasDeRuta = (rutaId: number) => http.get<RutaTarifasMapa>(`/gestion-tarifas/ruta/${rutaId}`)
export const fetchTarifasDeTrayecto = (origenId: number, destinoId: number) => http.get<RutaTarifasMapa>(`/gestion-tarifas/trayecto/${origenId}/${destinoId}`)
export const fetchTarifasDeEnclave = (enclaveId: number) => http.get<RutaTarifasMapa>(`/gestion-tarifas/enclave/${enclaveId}`)

export const crearTarifa = (cuerpo: Record<string, unknown>) => http.post<{ id: number }>('/boleto_tarifas', cuerpo, { headers: { 'Content-Type': 'application/ld+json' } })
export const cambiarTarifa = (id: number, cambio: Record<string, unknown>) => http.patch<unknown>(`/boleto_tarifas/${id}`, cambio)
export const borrarTarifa = (id: number) => http.delete<null>(`/boleto_tarifas/${id}`)

/** Una clase de bus o un bus, para las listas del diálogo. */
export interface OpcionCatalogo {
  id: number
  etiqueta: string
}
