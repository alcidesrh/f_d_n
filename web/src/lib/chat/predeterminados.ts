/** Transporte de `/api/chat/predeterminados` (capacidad `chat.predeterminados`). */
import { http, request } from '#lib/api/http.ts'
import { carga, type Borrador, type MensajePredeterminado, type OpcionesPredeterminados } from '#lib/dominio/chat/predeterminados.ts'

const BASE = '/chat/predeterminados'

export const fetchPredeterminados = () => http.get<{ mensajes: MensajePredeterminado[]; opciones: OpcionesPredeterminados }>(BASE)
export const crearPredeterminado = (b: Borrador) => http.post<MensajePredeterminado>(BASE, carga(b))
export const editarPredeterminado = (id: number, b: Borrador) => request<MensajePredeterminado>(`${BASE}/${id}`, { method: 'PUT', body: carga(b) })
export const activarPredeterminado = (id: number, activo: boolean) => http.post<MensajePredeterminado>(`${BASE}/${id}/activo`, { activo })
export const eliminarPredeterminado = (id: number) => http.delete(`${BASE}/${id}`)
export const probarPredeterminado = (id: number) => http.post<{ enviado: boolean }>(`${BASE}/${id}/probar`, {})
